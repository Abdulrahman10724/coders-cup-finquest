import { AnnouncementConsole, AuditConsole, ContentConsole, PolicyConsole, RoundControlConsole, SubmissionConsole, TeamsConsole } from "@/features/admin/admin-console";

export default async function AdminSectionPage({params}:{params:Promise<{section:string}>}){const {section}=await params;
  if(section==='teams')return <TeamsConsole/>; if(section==='credentials')return <TeamsConsole credentialsOnly/>;
  if(section==='round-control')return <RoundControlConsole/>; if(section==='timer')return <RoundControlConsole timerOnly/>;
  if(section==='monitoring')return <SubmissionConsole monitoring/>; if(section==='submissions')return <SubmissionConsole/>;
  if(section==='announcements')return <AnnouncementConsole/>; if(section==='audit')return <AuditConsole/>;
  if(section==='content')return <ContentConsole/>;
  return <PolicyConsole section={section}/>;
}
