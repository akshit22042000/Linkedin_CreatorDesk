import { load } from "@/api/load";
import { Calendar } from "@/components/money/Calendar";

export default async function BrandCalendar() {
  const { events: ev } = await load("brandCalendar");
  return <div className="stack"><div className="page-head"><div><h1>Content calendar</h1><p>Drafts, go-live dates and payments across your campaigns.</p></div></div><Calendar events={ev} /></div>;
}
