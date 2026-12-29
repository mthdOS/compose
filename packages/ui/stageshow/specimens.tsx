/* oxlint-disable max-lines, react-doctor/no-multi-comp, react-doctor/no-giant-component, react-doctor/only-export-components */
import { ChevronDownIcon, HeartIcon, StarIcon, TrashCanIcon } from "@compose/symbols/unicode";
import {
  Accordion,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from "@compose/ui/components/accordion";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@compose/ui/components/alert-dialog";
import {
  Autocomplete,
  AutocompleteEmpty,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
  AutocompletePopup,
} from "@compose/ui/components/autocomplete";
import { Avatar, AvatarFallback } from "@compose/ui/components/avatar";
import { Badge } from "@compose/ui/components/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@compose/ui/components/breadcrumb";
import { Button } from "@compose/ui/components/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardPanel,
  CardTitle,
} from "@compose/ui/components/card";
import { Calendar } from "@compose/ui/components/calendar";
import { Checkbox } from "@compose/ui/components/checkbox";
import { CheckboxGroup } from "@compose/ui/components/checkbox-group";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@compose/ui/components/collapsible";
import {
  Combobox,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
} from "@compose/ui/components/combobox";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
} from "@compose/ui/components/dialog";
import { Dnd, DndHandle, DndItem, type DndLayout } from "@compose/ui/components/dnd";
import {
  Drawer,
  DrawerClose,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerPanel,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@compose/ui/components/drawer";
import { Input } from "@compose/ui/components/input";
import { Kbd, KbdGroup } from "@compose/ui/components/kbd";
import { Label } from "@compose/ui/components/label";
import {
  Menu,
  MenuCheckboxItem,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuSub,
  MenuSubPopup,
  MenuSubTrigger,
  MenuTrigger,
} from "@compose/ui/components/menu";
import { Meter } from "@compose/ui/components/meter";
import { NativeSelect } from "@compose/ui/components/native-select";
import {
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
} from "@compose/ui/components/number-field";
import { OTPField, OTPFieldInput, OTPFieldSeparator } from "@compose/ui/components/otp-field";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@compose/ui/components/pagination";
import {
  Popover,
  PopoverDescription,
  PopoverPopup,
  PopoverTitle,
  PopoverTrigger,
} from "@compose/ui/components/popover";
import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
  ProgressValue,
} from "@compose/ui/components/progress";
import { Radio, RadioGroup } from "@compose/ui/components/radio-group";
import { ScrollArea } from "@compose/ui/components/scroll-area";
import { Scrubber } from "@compose/ui/components/scrubber";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "@compose/ui/components/select";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@compose/ui/components/sidebar";
import { Skeleton } from "@compose/ui/components/skeleton";
import { Slider, type SliderValue } from "@compose/ui/components/slider";
import { Spinner } from "@compose/ui/components/spinner";
import { Switch } from "@compose/ui/components/switch";
import {
  Table,
  TableBody,
  TableCell,
  type TableColumn,
  TableHead,
  TableHeader,
  TablePagination,
  TableRow,
  TableSelectCell,
  TableSelectHead,
  useTable,
} from "@compose/ui/components/table";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@compose/ui/components/tabs";
import { Textarea } from "@compose/ui/components/textarea";
import { toastManager } from "@compose/ui/components/toast";
import { Toggle } from "@compose/ui/components/toggle";
import { ToggleGroup, ToggleGroupItem } from "@compose/ui/components/toggle-group";
import {
  Tooltip,
  TooltipPopup,
  TooltipProvider,
  TooltipTrigger,
} from "@compose/ui/components/tooltip";
import { cn } from "@compose/ui/lib/utils";
import { Fragment, useId, useState, type ReactNode } from "react";

type SpecimenGroup =
  | "Actions and inputs"
  | "Rich input"
  | "Display"
  | "Navigation"
  | "Overlays and feedback";

export interface Specimen {
  group: SpecimenGroup;
  title: string;
  note?: string;
  body: ReactNode;
}

function Row({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-2", className)}>{children}</div>
  );
}

function Stack({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex min-w-0 flex-col gap-3", className)}>{children}</div>;
}

const FEEDS = [
  { value: "1", label: "Option 1" },
  { value: "2", label: "Option 2" },
  { value: "3", label: "Option 3" },
];

const CHOICES = ["Option 1", "Option 2", "Option 3"];

function SelectSpecimen() {
  return (
    <Select defaultValue="1" items={FEEDS}>
      <SelectTrigger aria-label="Option">
        <SelectValue />
      </SelectTrigger>
      <SelectPopup>
        {FEEDS.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}

function CheckboxSpecimen() {
  return (
    <Stack>
      <Label>
        <Checkbox defaultChecked /> Checked
      </Label>
      <Label>
        <Checkbox /> Unchecked
      </Label>
    </Stack>
  );
}

function CheckboxGroupSpecimen() {
  return (
    <CheckboxGroup aria-label="Options" defaultValue={["1"]}>
      {["1", "2"].map((value) => (
        <Label key={value}>
          <Checkbox value={value} /> Option {value}
        </Label>
      ))}
    </CheckboxGroup>
  );
}

function RadioSpecimen() {
  return (
    <RadioGroup aria-label="Options" defaultValue="1">
      <Label>
        <Radio value="1" /> Option 1
      </Label>
      <Label>
        <Radio value="2" /> Option 2
      </Label>
    </RadioGroup>
  );
}

function SwitchSpecimen() {
  return (
    <Stack>
      <Label>
        <Switch aria-label="On" defaultChecked /> On
      </Label>
      <Label>
        <Switch aria-label="Off" /> Off
      </Label>
    </Stack>
  );
}

function NumberFieldSpecimen() {
  return (
    <NumberField defaultValue={2} max={10} min={0}>
      <NumberFieldGroup>
        <NumberFieldDecrement />
        <NumberFieldInput aria-label="Quantity" />
        <NumberFieldIncrement />
      </NumberFieldGroup>
    </NumberField>
  );
}

function AutocompleteSpecimen() {
  return (
    <Autocomplete items={CHOICES}>
      <AutocompleteInput aria-label="Option" placeholder="Search" />
      <AutocompletePopup>
        <AutocompleteEmpty>No results</AutocompleteEmpty>
        <AutocompleteList>
          {(item: string) => (
            <AutocompleteItem key={item} value={item}>
              {item}
            </AutocompleteItem>
          )}
        </AutocompleteList>
      </AutocompletePopup>
    </Autocomplete>
  );
}

function ComboboxSpecimen() {
  return (
    <Combobox items={CHOICES}>
      <ComboboxInput aria-label="Option" placeholder="Select an option" />
      <ComboboxPopup>
        <ComboboxEmpty>No results</ComboboxEmpty>
        <ComboboxList>
          {(item: string) => (
            <ComboboxItem key={item} value={item}>
              {item}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxPopup>
    </Combobox>
  );
}

function OtpSpecimen() {
  const id = useId();
  return (
    <>
      <Label className="sr-only" htmlFor={id}>
        Verification code
      </Label>
      <OTPField
        id={id}
        length={6}
        onValueComplete={() => toastManager.add({ title: "Code accepted", type: "success" })}
      >
        {Array.from({ length: 6 }, (_, index) => (
          <Fragment key={index}>
            {index === 3 && <OTPFieldSeparator />}
            <OTPFieldInput aria-label={index === 0 ? undefined : `Digit ${index + 1}`} />
          </Fragment>
        ))}
      </OTPField>
    </>
  );
}

function SliderSpecimen() {
  const [volume, setVolume] = useState<SliderValue>(40);
  return <Slider label="Label" onChange={setVolume} showValue value={volume} />;
}

function ScrubberSpecimen() {
  const label = (index: number): string => `Item ${index + 1}`;
  return (
    <div className="pt-6">
      <Scrubber
        aria-label="Scrubber"
        count={48}
        defaultValue={20}
        getAriaValueText={label}
        getLabel={label}
      />
    </div>
  );
}

const DND_LAYOUT: DndLayout = [
  { id: "One", x: 0, y: 0, w: 2, h: 1 },
  { id: "Two", x: 2, y: 0, w: 1, h: 2 },
  { id: "Three", x: 0, y: 1, w: 2, h: 1 },
];

function DndSpecimen() {
  return (
    <Dnd aria-label="Items" columns={3} defaultLayout={DND_LAYOUT}>
      {DND_LAYOUT.map(({ id }) => (
        <DndItem
          className="flex items-start gap-1 p-1.5 text-sm leading-7 sm:leading-6"
          id={id}
          key={id}
          label={id}
        >
          <DndHandle />
          {id}
        </DndItem>
      ))}
    </Dnd>
  );
}

function CardSpecimen() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Title</CardTitle>
        <CardDescription>Description</CardDescription>
      </CardHeader>
      <CardPanel>Content</CardPanel>
    </Card>
  );
}

const TABLE_ROWS = Array.from({ length: 6 }, (_, index) => ({
  id: `${index + 1}`,
  name: `Row ${index + 1}`,
  value: ((index * 7) % 5) * 10,
}));

const TABLE_COLUMNS: TableColumn<(typeof TABLE_ROWS)[number]>[] = [
  { id: "name", label: "Name", sort: true },
  { align: "end", id: "value", label: "Value", sort: true },
];

function TableSpecimen() {
  const table = useTable({
    columns: TABLE_COLUMNS,
    data: TABLE_ROWS,
    defaultPagination: { pageIndex: 0, pageSize: 4 },
    defaultSelection: { 2: true },
    defaultSorting: [{ desc: true, id: "value" }],
    getRowId: ({ id }) => id,
  });
  return (
    <div>
      <Table aria-label="Rows">
        <TableHeader>
          <TableRow>
            <TableSelectHead {...table.selectPage} label="Select all rows on this page" />
            {table.columns.map((column) => (
              <TableHead key={column.id} {...column.head} />
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.rows.map((row) => (
            <TableRow key={row.id} selected={row.selected}>
              <TableSelectCell {...row.select} label={`Select ${row.data.name}`} />
              {table.columns.map((column) => (
                <TableCell align={column.align} key={column.id}>
                  {column.render(row.data)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <TablePagination {...table.pages} />
    </div>
  );
}

function ProgressSpecimen() {
  return (
    <Progress value={64}>
      <div className="flex items-baseline justify-between gap-2">
        <ProgressLabel>Label</ProgressLabel>
        <ProgressValue />
      </div>
      <ProgressTrack>
        <ProgressIndicator />
      </ProgressTrack>
    </Progress>
  );
}

function CollapsibleSpecimen() {
  return (
    <Collapsible>
      <CollapsibleTrigger render={<Button variant="raised" />}>Toggle</CollapsibleTrigger>
      <CollapsiblePanel>
        <p className="pt-2 text-muted-foreground text-sm">Content</p>
      </CollapsiblePanel>
    </Collapsible>
  );
}

function AccordionSpecimen() {
  return (
    <Accordion defaultValue={["1"]}>
      {["1", "2"].map((value) => (
        <AccordionItem key={value} value={value}>
          <AccordionTrigger>Title {value}</AccordionTrigger>
          <AccordionPanel>Content</AccordionPanel>
        </AccordionItem>
      ))}
    </Accordion>
  );
}

function CalendarSpecimen() {
  const [selected, setSelected] = useState<Date | undefined>(undefined);
  return (
    <div className="flex justify-center">
      <Calendar fixedWeeks mode="single" onSelect={setSelected} selected={selected} />
    </div>
  );
}

function SkeletonSpecimen() {
  return (
    <div aria-busy="true" className="flex flex-col gap-2">
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-full" />
    </div>
  );
}

function TabsSpecimen() {
  return (
    <Tabs defaultValue="1">
      <TabsList>
        <TabsTab value="1">Tab 1</TabsTab>
        <TabsTab value="2">Tab 2</TabsTab>
      </TabsList>
      <TabsPanel className="text-sm text-muted-foreground" value="1">
        Panel 1
      </TabsPanel>
      <TabsPanel className="text-sm text-muted-foreground" value="2">
        Panel 2
      </TabsPanel>
    </Tabs>
  );
}

const ROWS = Array.from({ length: 12 }, (_, index) => `Item ${index + 1}`);

function BreadcrumbSpecimen() {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink href="#">Level 1</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>Current</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}

function PaginationSpecimen() {
  return (
    <Pagination>
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious href="#" />
        </PaginationItem>
        <PaginationItem>
          <PaginationLink href="#">1</PaginationLink>
        </PaginationItem>
        <PaginationItem>
          <PaginationLink href="#" isActive>
            2
          </PaginationLink>
        </PaginationItem>
        <PaginationItem>
          <PaginationNext href="#" />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}

function ScrollAreaSpecimen() {
  return (
    <ScrollArea
      className="h-44 rounded-lg border border-transparent shadow-raised bg-background"
      scrollFade
    >
      <ul className="m-0 flex list-none flex-col gap-2 p-3 text-sm">
        {ROWS.map((row) => (
          <li key={row}>{row}</li>
        ))}
      </ul>
    </ScrollArea>
  );
}

function DialogSpecimen() {
  return (
    <Dialog>
      <DialogTrigger render={<Button />}>Open dialog</DialogTrigger>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>Title</DialogTitle>
          <DialogDescription>Description</DialogDescription>
        </DialogHeader>
        <DialogPanel>Content</DialogPanel>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
          <DialogClose render={<Button />}>Confirm</DialogClose>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

function AlertDialogSpecimen() {
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="destructive-raised" />}>
        <TrashCanIcon /> Delete
      </AlertDialogTrigger>
      <AlertDialogPopup>
        <AlertDialogHeader>
          <AlertDialogTitle>Title</AlertDialogTitle>
          <AlertDialogDescription>Description</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="ghost" />}>Cancel</AlertDialogClose>
          <AlertDialogClose render={<Button variant="destructive" />}>Delete</AlertDialogClose>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  );
}

function DrawerSpecimen() {
  return (
    <Drawer position="bottom">
      <DrawerTrigger render={<Button variant="raised" />}>Open drawer</DrawerTrigger>
      <DrawerPopup showBar>
        <DrawerHeader>
          <DrawerTitle>Title</DrawerTitle>
          <DrawerDescription>Description</DrawerDescription>
        </DrawerHeader>
        <DrawerPanel>Content</DrawerPanel>
        <DrawerFooter>
          <DrawerClose render={<Button variant="ghost" />}>Cancel</DrawerClose>
          <DrawerClose render={<Button />}>Confirm</DrawerClose>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}

function PopoverSpecimen() {
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="raised" />}>Open popover</PopoverTrigger>
      <PopoverPopup>
        <PopoverTitle>Title</PopoverTitle>
        <PopoverDescription>Description</PopoverDescription>
      </PopoverPopup>
    </Popover>
  );
}

function TooltipSpecimen() {
  return (
    <TooltipProvider>
      <Row className="justify-center">
        <Tooltip>
          <TooltipTrigger render={<Button aria-label="Star" size="icon" variant="raised" />}>
            <StarIcon />
          </TooltipTrigger>
          <TooltipPopup>Label</TooltipPopup>
        </Tooltip>
      </Row>
    </TooltipProvider>
  );
}

function MenuSpecimen() {
  return (
    <Menu>
      <MenuTrigger render={<Button variant="raised" />}>Open menu</MenuTrigger>
      <MenuPopup>
        <MenuItem>Item 1</MenuItem>
        <MenuItem>Item 2</MenuItem>
        <MenuSeparator />
        <MenuCheckboxItem defaultChecked>Checkbox item</MenuCheckboxItem>
        <MenuSeparator />
        <MenuSub>
          <MenuSubTrigger>Submenu</MenuSubTrigger>
          <MenuSubPopup>
            <MenuItem>Item 1</MenuItem>
          </MenuSubPopup>
        </MenuSub>
      </MenuPopup>
    </Menu>
  );
}

const TOASTS = {
  Success: () => toastManager.add({ title: "Changes saved", type: "success" }),
  Error: () => toastManager.add({ title: "Couldn’t save changes", type: "error" }),
  Info: () => toastManager.add({ title: "Waiting for approval", type: "info" }),
  Warning: () => toastManager.add({ title: "Request expires soon", type: "warning" }),
  Loading: () =>
    void toastManager.promise(new Promise((resolve) => setTimeout(resolve, 1600)), {
      loading: "Saving changes",
      success: "Changes saved",
      error: "Couldn’t save changes",
    }),
  Plain: () => toastManager.add({ title: "Link copied" }),
  Separate: () =>
    toastManager.add({ id: crypto.randomUUID(), title: "Report exported", type: "success" }),
};

/** Every example shares one toast, so one morphs into the next; Separate stacks a toast of its own. */
function ToastSpecimen() {
  return (
    <Row className="flex-nowrap justify-center">
      <Button onClick={TOASTS.Success} variant="raised">
        Show toast
      </Button>
      <Menu>
        <MenuTrigger render={<Button aria-label="Toast examples" size="icon" variant="raised" />}>
          <ChevronDownIcon />
        </MenuTrigger>
        <MenuPopup>
          {Object.entries(TOASTS).map(([name, show]) => (
            <MenuItem closeOnClick={false} key={name} onClick={() => void show()}>
              {name}
            </MenuItem>
          ))}
        </MenuPopup>
      </Menu>
    </Row>
  );
}

/* Order: importance, then group. DOM order is reading order. */

/** Pressing a link moves the line beside the current one. `/sidebar.html` has the whole component. */
function SidebarSpecimen() {
  const [current, setCurrent] = useState("Inbox");
  return (
    <Sidebar className="h-auto w-40 bg-transparent" collapsible="none">
      <SidebarContent className="py-0">
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarMenu>
            {["Inbox", "People", "Settings"].map((title) => (
              <SidebarMenuItem key={title}>
                <SidebarMenuButton isActive={title === current} onClick={() => setCurrent(title)}>
                  {title}
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}

export const SPECIMENS: Specimen[] = [
  { group: "Actions and inputs", title: "Button", body: <Button>Button</Button> },
  {
    group: "Actions and inputs",
    title: "Input",
    body: <Input aria-label="Name" placeholder="Input" />,
  },
  {
    group: "Actions and inputs",
    title: "Textarea",
    body: <Textarea aria-label="Textarea" placeholder="Textarea" />,
  },
  { group: "Actions and inputs", title: "Select", body: <SelectSpecimen /> },
  { group: "Actions and inputs", title: "Checkbox", body: <CheckboxSpecimen /> },
  { group: "Actions and inputs", title: "Checkbox group", body: <CheckboxGroupSpecimen /> },
  { group: "Actions and inputs", title: "Radio group", body: <RadioSpecimen /> },
  { group: "Actions and inputs", title: "Switch", body: <SwitchSpecimen /> },
  {
    group: "Actions and inputs",
    title: "Toggle",
    body: (
      <Toggle aria-label="Favourite" variant="outline">
        <HeartIcon />
      </Toggle>
    ),
  },
  {
    group: "Actions and inputs",
    title: "Toggle group",
    body: (
      <ToggleGroup aria-label="Options" defaultValue={["1"]}>
        <ToggleGroupItem value="1">Item 1</ToggleGroupItem>
        <ToggleGroupItem value="2">Item 2</ToggleGroupItem>
      </ToggleGroup>
    ),
  },
  { group: "Actions and inputs", title: "Number field", body: <NumberFieldSpecimen /> },
  {
    group: "Actions and inputs",
    title: "Native select",
    body: (
      <NativeSelect aria-label="Option" className="w-full" defaultValue="1">
        <option value="1">Option 1</option>
        <option value="2">Option 2</option>
      </NativeSelect>
    ),
  },

  { group: "Rich input", title: "Autocomplete", body: <AutocompleteSpecimen /> },
  { group: "Rich input", title: "Combobox", body: <ComboboxSpecimen /> },
  { group: "Rich input", title: "Calendar", body: <CalendarSpecimen /> },
  { group: "Rich input", title: "OTP field", body: <OtpSpecimen /> },
  { group: "Rich input", title: "Slider", body: <SliderSpecimen /> },
  { group: "Rich input", title: "Scrubber", body: <ScrubberSpecimen /> },

  { group: "Display", title: "Card", body: <CardSpecimen /> },
  { group: "Display", title: "Badge", body: <Badge>Badge</Badge> },
  {
    group: "Display",
    title: "Avatar",
    body: (
      <Avatar className="size-10">
        <AvatarFallback>A</AvatarFallback>
      </Avatar>
    ),
  },
  { group: "Display", title: "Dnd", body: <DndSpecimen /> },
  { group: "Display", title: "Table", body: <TableSpecimen /> },
  { group: "Display", title: "Progress", body: <ProgressSpecimen /> },
  { group: "Display", title: "Meter", body: <Meter aria-label="Usage" value={40} /> },
  { group: "Display", title: "Accordion", body: <AccordionSpecimen /> },
  { group: "Display", title: "Collapsible", body: <CollapsibleSpecimen /> },
  { group: "Display", title: "Skeleton", body: <SkeletonSpecimen /> },
  {
    group: "Display",
    title: "Spinner",
    body: (
      <div className="flex justify-center">
        <Spinner className="size-6 text-muted-foreground" />
      </div>
    ),
  },
  {
    group: "Display",
    title: "Kbd",
    body: (
      <KbdGroup>
        <Kbd>⌘</Kbd>
        <Kbd>K</Kbd>
      </KbdGroup>
    ),
  },

  { group: "Navigation", title: "Tabs", body: <TabsSpecimen /> },
  { group: "Navigation", title: "Breadcrumb", body: <BreadcrumbSpecimen /> },
  { group: "Navigation", title: "Pagination", body: <PaginationSpecimen /> },
  { group: "Navigation", title: "Sidebar", body: <SidebarSpecimen /> },
  { group: "Navigation", title: "Scroll area", body: <ScrollAreaSpecimen /> },

  { group: "Overlays and feedback", title: "Dialog", body: <DialogSpecimen /> },
  { group: "Overlays and feedback", title: "Alert dialog", body: <AlertDialogSpecimen /> },
  { group: "Overlays and feedback", title: "Drawer", body: <DrawerSpecimen /> },
  { group: "Overlays and feedback", title: "Popover", body: <PopoverSpecimen /> },
  { group: "Overlays and feedback", title: "Tooltip", body: <TooltipSpecimen /> },
  { group: "Overlays and feedback", title: "Menu", body: <MenuSpecimen /> },
  { group: "Overlays and feedback", title: "Toast", body: <ToastSpecimen /> },
];
