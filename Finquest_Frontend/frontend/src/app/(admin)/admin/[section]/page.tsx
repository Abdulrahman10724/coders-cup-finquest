import { notFound } from "next/navigation";
import { JudgingConsole, ResultsConsole, RoundControlConsole, SettingsConsole, SubmissionConsole, TeamsConsole } from "@/features/admin/admin-console";

export default async function AdminSectionPage({params}:{params:Promise<{section:string}>}){const {section}=await params;
  if(section==='teams')return <TeamsConsole/>;
  if(section==='round-control')return <RoundControlConsole/>; if(section==='timer')return <RoundControlConsole timerOnly/>;
  if(section==='submissions')return <SubmissionConsole/>; if(section==='judging')return <JudgingConsole/>;
  if(section==='leaderboard'||section==='results')return <ResultsConsole/>;
  if(section==='settings')return <SettingsConsole/>;
  notFound();
}
