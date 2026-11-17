from decimal import Decimal
from uuid import UUID, uuid4, uuid5
import psycopg
from fastapi import HTTPException
from psycopg.types.json import Jsonb
from app.core.security import AuthenticatedUser
from app.repositories.finance import FinanceRepository
from app.round3.borrowers.round2_bridge import sync_team_round2_loans
from app.round3.engine import CrisisRuleError, available_liquidity, opening_state, simulate
from app.round3.living_vault import LivingVaultError, advance_turn as advance_game_turn, objective_results, station_contract

class Round3Repository:
    def __init__(self, connection: psycopg.Connection, user: AuthenticatedUser):
        self.connection, self.user, self.finance = connection, user, FinanceRepository(connection, user)
    def team_id(self): return self.finance.team_id()
    def scenario(self, scenario_id: UUID | None = None):
        sql = """select s.*,cv.content_key,cv.version content_version,r.status round_status,r.starts_at,r.ends_at from public.round3_crisis_scenarios s join public.competition_content_versions cv on cv.id=s.id join public.rounds r on r.id=s.round_id left join public.round_runtime_controls rc on rc.round_id=r.id where cv.state='published' and cv.published_at<=now() and r.status='open' and coalesce(rc.state,'open')='open' and (r.starts_at is null or r.starts_at<=now()) and (r.ends_at is null or r.ends_at>now())"""
        args=()
        if scenario_id: sql += " and s.id=%s"; args=(scenario_id,)
        row=self.connection.execute(sql+" order by cv.published_at desc limit 1",args).fetchone()
        if not row: raise HTTPException(403,"Round 3 crisis scenario has not been released.")
        return row
    def _session(self, scenario_id, lock=False):
        suffix=" for update" if lock else ""
        return self.connection.execute("select s.*,st.* from public.round3_game_sessions s join public.round3_financial_states st on st.session_id=s.id where s.team_id=%s and s.scenario_id=%s"+suffix,(self.team_id(),scenario_id)).fetchone()
    @staticmethod
    def _plain(row):
        keys=("original_round2_treasury","unrestricted_cash","unallocated_round2_reserve","restricted_cash","committed_liquidity","minimum_required_reserves","outstanding_withdrawals","paid_withdrawals","loan_exposure","principal_recovered","realized_losses","financing_liabilities","financing_costs","maturity_obligations","security_commitments","borrower_exposures","assets","liabilities","pending_asset_settlements","collateral_commitments","released_event_keys","pending_consequences","vault_balances","channel_usage","pending_transfers","obligations","financing_facilities","scheduled_collections","borrower_decisions","defense_resources","defense_deployments","known_threats","resolved_threats","domain_events")
        return {key: row[key] for key in keys}
    @staticmethod
    def _snapshot(value):
        if isinstance(value, Decimal): return str(value)
        if isinstance(value, dict): return {key: Round3Repository._snapshot(item) for key,item in value.items()}
        if isinstance(value, list): return [Round3Repository._snapshot(item) for item in value]
        return value
    @staticmethod
    def _public_scenario(scenario, chapter_key):
        config = scenario["configuration"]
        chapter = next((item for item in config.get("chapters", []) if item.get("key") == chapter_key), None)
        return {"id": str(scenario["id"]), "content_version": scenario["content_version"],
                "ruleset_version": scenario["ruleset_version"], "current_chapter": chapter,
                "allowed_action_categories": config.get("allowed_action_categories", []),
                "released_events": [event for event in config.get("released_events", []) if event.get("released") is True]}
    def _response(self, row, scenario):
        state=self._plain(row)
        return {"session_id":row["id"],"scenario_id":row["scenario_id"],"state_revision":row["state_revision"],"current_chapter_key":row["current_chapter_key"],"current_turn":row["current_turn"],"turn_status":row["turn_status"],"source_contract_id":row["source_contract_id"],"source_round2_content_version_id":row["source_round2_content_version_id"],"source_round2_ruleset_version":row["source_round2_ruleset_version"],"round3_ruleset_version":row["round3_ruleset_version"],"state":self._snapshot(state),"available_liquidity":available_liquidity(state),"public_scenario":self._public_scenario(scenario,row["current_chapter_key"])}
    def released_scenario(self):
        scenario = self.scenario()
        return self._public_scenario(scenario, scenario["configuration"]["initial_chapter_key"])
    def initialize(self, scenario_id):
        scenario=self.scenario(scenario_id); existing=self._session(scenario_id)
        if existing:return self._response(existing,scenario)
        team=self.team_id(); cfg=scenario["configuration"]
        with self.connection.transaction():
            self.connection.execute("select pg_advisory_xact_lock(hashtext(%s))",(f"round3-session:{team}:{scenario_id}",))
            existing=self._session(scenario_id,True)
            if existing:return self._response(existing,scenario)
            baseline=self.connection.execute("""select b.* from public.round3_financial_baselines b join public.loan_contracts c on c.id=b.source_contract_id and c.team_id=b.team_id and c.scenario_id=b.scenario_id and c.content_version_id=b.content_version_id where b.team_id=%s order by b.created_at desc limit 1""",(team,)).fetchone()
            if not baseline: raise HTTPException(403,"A finalized Round 2 loan contract is required before Round 3 can begin.")
            allowed_versions = cfg.get("allowed_round2_content_version_ids")
            allowed_rulesets = cfg.get("allowed_round2_ruleset_versions")
            if allowed_versions and str(baseline["content_version_id"]) not in allowed_versions: raise HTTPException(409,"The finalized Round 2 content version is not compatible with this crisis scenario.")
            if allowed_rulesets and baseline["ruleset_version"] not in allowed_rulesets: raise HTTPException(409,"The finalized Round 2 ruleset is not compatible with this crisis scenario.")
            session=self.connection.execute("""insert into public.round3_game_sessions(team_id,baseline_id,scenario_id,source_contract_id,source_round2_scenario_id,source_round2_content_version_id,source_round2_ruleset_version,round3_ruleset_version,current_chapter_key) values(%s,%s,%s,%s,%s,%s,%s,%s,%s) returning *""",(team,baseline["id"],scenario_id,baseline["source_contract_id"],baseline["scenario_id"],baseline["content_version_id"],baseline["ruleset_version"],scenario["ruleset_version"],cfg["initial_chapter_key"])).fetchone()
            try: initial=opening_state(baseline,cfg)
            except CrisisRuleError as exc: raise HTTPException(409,str(exc)) from exc
            json_keys=("borrower_exposures","assets","liabilities","pending_asset_settlements","collateral_commitments","released_event_keys","pending_consequences","vault_balances","channel_usage","pending_transfers","obligations","financing_facilities","scheduled_collections","borrower_decisions","defense_resources","defense_deployments","known_threats","resolved_threats","domain_events")
            columns="session_id,original_round2_treasury,unrestricted_cash,unallocated_round2_reserve,restricted_cash,minimum_required_reserves,outstanding_withdrawals,loan_exposure,"+",".join(json_keys)
            values=(session["id"],initial["original_round2_treasury"],initial["unrestricted_cash"],initial["unallocated_round2_reserve"],initial["restricted_cash"],initial["minimum_required_reserves"],initial["outstanding_withdrawals"],initial["loan_exposure"],*[Jsonb(self._snapshot(initial[key])) for key in json_keys])
            state=self.connection.execute(f"insert into public.round3_financial_states({columns}) values({','.join(['%s']*len(values))}) returning *",values).fetchone()
            # Idempotent Round 2 → Round 3 borrower unlock + actual loan import.
            # Does not alter liquidity; opening cash already includes unused R2 allocation.
            sync_team_round2_loans(self.connection, team)
            return self._response({**session,**state},scenario)
    def state(self, scenario_id):
        scenario=self.scenario(scenario_id); row=self._session(scenario_id)
        if not row: raise HTTPException(404,"Round 3 session has not been initialized.")
        return self._response(row,scenario)
    def station(self,scenario_id,station_id):
        scenario=self.scenario(scenario_id); row=self._session(scenario_id)
        if not row: raise HTTPException(404,"Round 3 session has not been initialized.")
        try: payload=station_contract(self._plain(row),scenario["configuration"],station_id,row["current_chapter_key"],row["current_turn"],row["state_revision"])
        except LivingVaultError as exc: raise HTTPException(403,str(exc)) from exc
        return {"scenario_id":scenario_id,"content_version":scenario["content_version"],**self._snapshot(payload)}
    def _persist_state(self,session_id,after):
        numeric=("unrestricted_cash","unallocated_round2_reserve","restricted_cash","committed_liquidity","outstanding_withdrawals","paid_withdrawals","loan_exposure","principal_recovered","realized_losses","financing_liabilities","financing_costs","maturity_obligations","security_commitments")
        json_keys=("borrower_exposures","assets","pending_asset_settlements","collateral_commitments","pending_consequences","vault_balances","channel_usage","pending_transfers","obligations","financing_facilities","scheduled_collections","borrower_decisions","defense_resources","defense_deployments","known_threats","resolved_threats","domain_events")
        self.connection.execute("update public.round3_financial_states set "+",".join([*(f"{key}=%s" for key in numeric),*(f"{key}=%s" for key in json_keys)])+",updated_at=now() where session_id=%s",(*[after[key] for key in numeric],*[Jsonb(self._snapshot(after[key])) for key in json_keys],session_id))
    @staticmethod
    def _attach_receipt(events,receipt_id):
        for index,event in enumerate(events):
            event["event_id"]=str(uuid5(receipt_id,str(index))); event["source_receipt_id"]=str(receipt_id)
    def preview(self,payload):
        scenario=self.scenario(payload.scenario_id); row=self._session(payload.scenario_id)
        if not row: raise HTTPException(404,"Initialize the Round 3 session first.")
        if row["turn_status"] != "open": raise HTTPException(409,"This Round 3 session is finalized.")
        if row["state_revision"]!=payload.expected_revision: raise HTTPException(409,"State has changed; refresh before previewing again.")
        try: after,ledger=simulate(self._plain(row),[a.model_dump(mode="json") for a in payload.actions],scenario["configuration"],chapter_key=row["current_chapter_key"],turn=row["current_turn"])
        except CrisisRuleError as exc: raise HTTPException(422,str(exc)) from exc
        return {"state":self._response({**row,**after},scenario),"ledger_preview":self._snapshot(ledger)}
    def commit(self,payload):
        scenario=self.scenario(payload.scenario_id); team=self.team_id()
        with self.connection.transaction():
            action_plan=[a.model_dump(mode="json") for a in payload.actions]
            prior=self.connection.execute("select r.*,s.scenario_id from public.round3_action_receipts r join public.round3_game_sessions s on s.id=r.session_id where r.team_id=%s and r.idempotency_key=%s",(team,payload.idempotency_key)).fetchone()
            if prior:
                if prior["scenario_id"] != payload.scenario_id or prior["expected_revision"] != payload.expected_revision or prior["action_plan"] != action_plan: raise HTTPException(409,"Idempotency key was already used for a different request.")
                row=self._session(payload.scenario_id); return {"receipt_id":prior["id"],"state":self._response(row,scenario),"idempotent_replay":True}
            row=self._session(payload.scenario_id,True)
            if not row: raise HTTPException(404,"Round 3 session has not been initialized.")
            prior=self.connection.execute("select r.*,s.scenario_id from public.round3_action_receipts r join public.round3_game_sessions s on s.id=r.session_id where r.team_id=%s and r.idempotency_key=%s",(team,payload.idempotency_key)).fetchone()
            if prior:
                if prior["scenario_id"] != payload.scenario_id or prior["expected_revision"] != payload.expected_revision or prior["action_plan"] != action_plan: raise HTTPException(409,"Idempotency key was already used for a different request.")
                return {"receipt_id":prior["id"],"state":self._response(row,scenario),"idempotent_replay":True}
            if row["turn_status"] != "open": raise HTTPException(409,"This Round 3 session is finalized.")
            if row["state_revision"]!=payload.expected_revision: raise HTTPException(409,"State has changed; refresh before committing.")
            try: after,ledger=simulate(self._plain(row),action_plan,scenario["configuration"],chapter_key=row["current_chapter_key"],turn=row["current_turn"])
            except CrisisRuleError as exc: raise HTTPException(422,str(exc)) from exc
            new_revision=row["state_revision"]+1
            receipt={"id":uuid4()}; new_events=after.get("domain_events",[])[len(row.get("domain_events",[])):]; self._attach_receipt(new_events,receipt["id"])
            self.connection.execute("""insert into public.round3_action_receipts(id,session_id,team_id,idempotency_key,expected_revision,resulting_revision,action_plan,before_state,after_state,actor_user_id) values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",(receipt["id"],row["id"],team,payload.idempotency_key,payload.expected_revision,new_revision,Jsonb(action_plan),Jsonb(self._snapshot(self._plain(row))),Jsonb(self._snapshot(after)),self.user.id))
            self._persist_state(row["id"],after)
            for i,item in enumerate(ledger): self.connection.execute("insert into public.round3_financial_ledger_entries(session_id,receipt_id,action_index,entry_type,resource_key,amount,direction,metadata) values(%s,%s,%s,%s,%s,%s,%s,%s)",(row["id"],receipt["id"],i,item["entry_type"],item["resource_key"],item["amount"],item["direction"],Jsonb(item.get("metadata",{}))))
            self.connection.execute("update public.round3_game_sessions set state_revision=%s,updated_at=now() where id=%s",(new_revision,row["id"]))
            self.connection.execute("insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,metadata) values(%s,'round3_actions_committed','round3_action_receipt',%s,%s)",(self.user.id,receipt["id"],Jsonb({"scenario_id":str(payload.scenario_id),"resulting_revision":new_revision})))
            updated=self._session(payload.scenario_id); return {"receipt_id":receipt["id"],"state":self._response(updated,scenario),"idempotent_replay":False}
    def advance_turn(self,payload):
        scenario=self.scenario(payload.scenario_id); team=self.team_id(); plan=[{"kind":"advance_turn"}]
        with self.connection.transaction():
            row=self._session(payload.scenario_id,True)
            if not row: raise HTTPException(404,"Round 3 session has not been initialized.")
            prior=self.connection.execute("select * from public.round3_action_receipts where team_id=%s and idempotency_key=%s",(team,payload.idempotency_key)).fetchone()
            if prior:
                if prior["session_id"]!=row["id"] or prior["expected_revision"]!=payload.expected_revision or prior["action_plan"]!=plan: raise HTTPException(409,"Idempotency key was already used for a different request.")
                return {"receipt_id":prior["id"],"state":self._response(row,scenario),"idempotent_replay":True}
            if row["turn_status"]!="open" or row["state_revision"]!=payload.expected_revision: raise HTTPException(409,"Session changed or is finalized.")
            try: after,events=advance_game_turn(self._plain(row),scenario["configuration"],row["current_turn"])
            except LivingVaultError as exc: raise HTTPException(422,str(exc)) from exc
            revision=row["state_revision"]+1
            receipt={"id":uuid4()}; self._attach_receipt(events,receipt["id"])
            self.connection.execute("insert into public.round3_action_receipts(id,session_id,team_id,idempotency_key,expected_revision,resulting_revision,action_plan,before_state,after_state,actor_user_id) values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",(receipt["id"],row["id"],team,payload.idempotency_key,payload.expected_revision,revision,Jsonb(plan),Jsonb(self._snapshot(self._plain(row))),Jsonb(self._snapshot(after)),self.user.id))
            self._persist_state(row["id"],after)
            for i,event in enumerate(events): self.connection.execute("insert into public.round3_financial_ledger_entries(session_id,receipt_id,action_index,entry_type,resource_key,amount,direction,metadata) values(%s,%s,%s,%s,%s,0,'memo',%s)",(row["id"],receipt["id"],i,event["type"],event["object_ids"][0] if event["object_ids"] else "bank",Jsonb(event)))
            self.connection.execute("update public.round3_game_sessions set current_turn=current_turn+1,state_revision=%s,updated_at=now() where id=%s",(revision,row["id"]))
            return {"receipt_id":receipt["id"],"state":self._response(self._session(payload.scenario_id),scenario),"idempotent_replay":False}
    def close_chapter(self,payload):
        scenario=self.scenario(payload.scenario_id); team=self.team_id(); plan=[{"kind":"close_chapter"}]
        with self.connection.transaction():
            row=self._session(payload.scenario_id,True)
            if not row: raise HTTPException(404,"Round 3 session has not been initialized.")
            prior=self.connection.execute("select * from public.round3_action_receipts where team_id=%s and idempotency_key=%s",(team,payload.idempotency_key)).fetchone()
            if prior:
                if prior["session_id"]!=row["id"] or prior["expected_revision"]!=payload.expected_revision or prior["action_plan"]!=plan: raise HTTPException(409,"Idempotency key was already used for a different request.")
                return {"receipt_id":prior["id"],"state":self._response(row,scenario),"idempotent_replay":True}
            if row["turn_status"]!="open" or row["state_revision"]!=payload.expected_revision: raise HTTPException(409,"Session changed or is finalized.")
            chapters=scenario["configuration"]["chapters"]; index=next((i for i,c in enumerate(chapters) if c["key"]==row["current_chapter_key"]),None)
            if index is None: raise HTTPException(409,"Current chapter is not part of the pinned scenario.")
            results=objective_results(self._plain(row),chapters[index].get("objectives",[]))
            if chapters[index].get("require_all_objectives") and any(item["status"]!="met" for item in results): raise HTTPException(422,"Required chapter objectives are not yet satisfied.")
            revision=row["state_revision"]+1; final=index==len(chapters)-1; next_key=row["current_chapter_key"] if final else chapters[index+1]["key"]
            receipt={"id":uuid4()}; after=self._plain(row); event={"type":"chapter_completed","station_id":"chapter","turn":row["current_turn"],"object_ids":[row["current_chapter_key"]],"changes":{"next_chapter":next_key,"finalized":final}}; self._attach_receipt([event],receipt["id"]); after["domain_events"]=[*after["domain_events"],event]
            self.connection.execute("insert into public.round3_action_receipts(id,session_id,team_id,idempotency_key,expected_revision,resulting_revision,action_plan,before_state,after_state,actor_user_id) values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",(receipt["id"],row["id"],team,payload.idempotency_key,payload.expected_revision,revision,Jsonb(plan),Jsonb(self._snapshot(self._plain(row))),Jsonb(self._snapshot(after)),self.user.id))
            self._persist_state(row["id"],after)
            self.connection.execute("insert into public.round3_chapter_results(session_id,team_id,chapter_key,turn_closed,state_revision,objective_results,closing_state) values(%s,%s,%s,%s,%s,%s,%s)",(row["id"],team,row["current_chapter_key"],row["current_turn"],revision,Jsonb(self._snapshot(results)),Jsonb(self._snapshot(self._plain(row)))))
            self.connection.execute("update public.round3_game_sessions set current_chapter_key=%s,state_revision=%s,turn_status=%s,finalized_at=case when %s then now() else null end,updated_at=now() where id=%s",(next_key,revision,"finalized" if final else "open",final,row["id"]))
            self.connection.execute("insert into public.round3_financial_ledger_entries(session_id,receipt_id,action_index,entry_type,resource_key,amount,direction,metadata) values(%s,%s,0,'chapter_completed',%s,0,'memo',%s)",(row["id"],receipt["id"],row["current_chapter_key"],Jsonb({"objective_results":self._snapshot(results),"next_chapter":next_key,"finalized":final})))
            return {"receipt_id":receipt["id"],"state":self._response(self._session(payload.scenario_id),scenario),"idempotent_replay":False}
    def history(self,scenario_id):
        self.scenario(scenario_id); row=self._session(scenario_id)
        if not row: raise HTTPException(404,"Round 3 session has not been initialized.")
        receipts=self.connection.execute("select id,expected_revision,resulting_revision,action_plan,before_state,after_state,actor_user_id,committed_at from public.round3_action_receipts where session_id=%s order by committed_at,id",(row["id"],)).fetchall()
        ledger=self.connection.execute("select receipt_id,action_index,entry_type,resource_key,amount,direction,metadata,created_at from public.round3_financial_ledger_entries where session_id=%s order by created_at,id",(row["id"],)).fetchall()
        by_receipt={str(item["id"]):{**item,"ledger":[]} for item in receipts}
        for entry in ledger: by_receipt[str(entry["receipt_id"])]["ledger"].append(entry)
        return self._snapshot(list(by_receipt.values()))
