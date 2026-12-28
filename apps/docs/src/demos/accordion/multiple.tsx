import {
  Accordion,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from "@compose/ui/components/accordion";

export default function AccordionMultiple() {
  return (
    <Accordion className="w-full max-w-96" defaultValue={["shipping", "returns"]} multiple>
      <AccordionItem value="shipping">
        <AccordionTrigger>Shipping</AccordionTrigger>
        <AccordionPanel>Orders leave within two working days.</AccordionPanel>
      </AccordionItem>
      <AccordionItem value="returns">
        <AccordionTrigger>Returns</AccordionTrigger>
        <AccordionPanel>Send anything back within 30 days.</AccordionPanel>
      </AccordionItem>
    </Accordion>
  );
}
