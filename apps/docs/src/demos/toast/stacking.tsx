import { Button } from "@compose/ui/components/button";
import { toastManager } from "@compose/ui/components/toast";
import { useRef } from "react";

export default function ToastStacking() {
  const reports = useRef(0);

  function exportReport() {
    reports.current += 1;
    toastManager.add({
      id: `report-${reports.current}`,
      title: `Report ${reports.current} exported`,
      type: "success",
    });
  }

  return (
    <Button onClick={exportReport} variant="raised">
      Export report
    </Button>
  );
}
