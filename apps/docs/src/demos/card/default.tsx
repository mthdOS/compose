import { Button } from "@compose/ui/components/button";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardPanel,
  CardTitle,
} from "@compose/ui/components/card";

export default function CardDemo() {
  return (
    <Card className="w-full max-w-80">
      <CardHeader>
        <CardTitle>Team plan</CardTitle>
        <CardDescription>Renews on 1 February</CardDescription>
      </CardHeader>
      <CardPanel className="text-sm">8 of 10 seats in use</CardPanel>
      <CardFooter>
        <Button variant="secondary">Add seats</Button>
      </CardFooter>
    </Card>
  );
}
