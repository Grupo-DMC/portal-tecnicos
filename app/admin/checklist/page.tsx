import ChecklistView from "@/components/admin/checklist/ChecklistView";
import { leerChecklist } from "@/lib/data/checklist-panel";
import SinAcceso from "@/components/admin/SinAcceso";
import { sesionCon } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ChecklistPage() {
  if (!(await sesionCon("checklist.ver"))) return <SinAcceso />;
  return <ChecklistView datos={await leerChecklist()} />;
}
