import { Calendar } from "@compose/ui/components/calendar";
import { useState } from "react";

export default function CalendarDemo() {
  const [day, setDay] = useState<Date | undefined>();
  return <Calendar fixedWeeks mode="single" onSelect={setDay} selected={day} />;
}
