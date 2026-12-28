import { Button } from "@compose/ui/components/button";
import { TextMorph } from "@compose/ui/components/text-morph";
import { useState } from "react";

export default function TextMorphDemo() {
  const [count, setCount] = useState(8);
  return (
    <div className="flex flex-col items-center gap-4">
      <p className="text-lg tabular-nums">
        <TextMorph>{`${count} unread`}</TextMorph>
      </p>
      <Button onClick={() => setCount((current) => current + 3)} variant="secondary">
        Receive 3 messages
      </Button>
    </div>
  );
}
