import { Button } from "@compose/ui/components/button";
import { toastManager } from "@compose/ui/components/toast";
import { useState } from "react";

const FEEDS = 10;
const importFeed = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 300));

export default function ToastProgress() {
  const [importing, setImporting] = useState(false);

  async function importFeeds() {
    setImporting(true);
    const progress = { label: "Feeds imported", max: FEEDS, value: 0 };
    const id = toastManager.add({
      data: { progress },
      id: "import",
      title: "Importing feeds",
      type: "loading",
    });
    for (let value = 1; value <= FEEDS; value++) {
      await importFeed();
      toastManager.update(id, { data: { progress: { ...progress, value } } });
    }
    toastManager.add({ id, title: "Feeds imported", type: "success" });
    setImporting(false);
  }

  return (
    <Button loading={importing} onClick={() => void importFeeds()} variant="raised">
      Import feeds
    </Button>
  );
}
