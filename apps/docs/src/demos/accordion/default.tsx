import {
  Accordion,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from "@compose/ui/components/accordion";

const QUESTIONS = [
  {
    question: "When am I billed?",
    answer: "On the first of each month, for the seats you used the month before.",
  },
  {
    question: "Can I change plans later?",
    answer: "Yes. The new price applies from the day you change it.",
  },
];

export default function AccordionDemo() {
  return (
    <Accordion className="w-full max-w-96" defaultValue={["When am I billed?"]}>
      {QUESTIONS.map(({ question, answer }) => (
        <AccordionItem key={question} value={question}>
          <AccordionTrigger>{question}</AccordionTrigger>
          <AccordionPanel>{answer}</AccordionPanel>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
