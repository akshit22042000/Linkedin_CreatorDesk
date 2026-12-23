import { load } from "@/api/load";
import { Calendar } from "@/components/money/Calendar";

export default async function CreatorCalendar() {
  const { events: ev } = await load("creatorCalendar");
  return <div className="stack"><div className="page-head"><div><h1>Calendar</h1><p>Your draft deadlines, go-live dates and expected payments.</p></div></div><Calendar events={ev} /></div>;
}
