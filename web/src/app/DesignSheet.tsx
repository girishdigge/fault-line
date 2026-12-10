// Dev-only component sheet (route #/design). App.tsx imports it behind import.meta.env.DEV, so production builds omit it.
// Every component appears in its default, disabled and selected states; hover, active and focus are exercised by tests.
import { Download, Info, Layers, Settings } from "lucide-react";
import { useState } from "react";
import {
  Badge, Button, Checkbox, DataTable, Dialog, DialogContent, DialogTrigger, Drawer, DrawerContent, DrawerTrigger, DsToaster, EmptyState,
  ErrorBanner, FixedStatement, IconButton, Kbd, KeyValue, ListRow, Menu, MenuContent, MenuItem, MenuTrigger, Panel, PartialBanner,
  Popover, PopoverContent, PopoverTrigger, SearchInput, Section, Select, Skeleton, SkeletonRows, Tabs, TabsContent, TabsList, TabsTrigger,
  TextInput, toast, ToggleGroup, ToggleGroupItem, Tooltip, type Column, type SortState,
} from "../design";
interface Site { name: string; duns: string; products: number }
const SITES: Site[] = [
  { name: "Example manufacturing site A", duns: "100000001", products: 12 },
  { name: "Example manufacturing site B", duns: "100000002", products: 3 },
  { name: "Example manufacturing site C", duns: "100000003", products: 120 },
];
const COLUMNS: Column<Site>[] = [
  { key: "name", header: "Site", sortable: true },
  { key: "duns", header: "DUNS" },
  { key: "products", header: "Products", sortable: true, numeric: true },
];
export default function DesignSheet() {
  const [sel, setSel] = useState<Set<string>>(new Set(["100000002"]));
  const [sort, setSort] = useState<SortState | null>(null);
  const [view, setView] = useState("radial");
  return (
    <div className="fl-dark h-full overflow-auto p-6" data-testid="design-sheet">
      <h1 className="mb-4 text-xl font-semibold">Design system component sheet</h1>
      <div className="grid grid-cols-2 gap-4">
        <Panel title="Buttons">
          <div className="flex flex-wrap items-center gap-2" data-testid="ds-buttons">
            <Button variant="primary">Primary</Button>
            <Button>Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Danger</Button>
            <Button variant="primary" disabled>Disabled</Button>
            <Button selected>Selected</Button>
            <Button className="h-auto py-3" data-testid="ds-btn-override">Utility override</Button>
            <IconButton label="Settings" icon={<Settings size={16} />} />
            <IconButton label="Download" icon={<Download size={16} />} variant="secondary" selected />
            <IconButton label="Info (disabled)" icon={<Info size={16} />} disabled />
            <Tooltip content="Layers tooltip"><IconButton label="Layers" icon={<Layers size={16} />} /></Tooltip>
          </div>
        </Panel>
        <Panel title="Inputs">
          <div className="flex flex-col gap-2">
            <TextInput aria-label="Name" placeholder="Name" />
            <TextInput aria-label="Disabled input" placeholder="Disabled" disabled />
            <SearchInput aria-label="Search sheet" placeholder="Search" />
            <Select aria-label="Mode" defaultValue="a"><option value="a">Manufacturing</option><option value="b">Evidence</option></Select>
            <div className="flex gap-4">
              <Checkbox label="Unchecked" />
              <Checkbox label="Checked" defaultChecked />
              <Checkbox label="Disabled" disabled />
            </div>
            <ToggleGroup type="single" value={view} onValueChange={(v) => v && setView(v)} aria-label="Layout">
              <ToggleGroupItem value="radial">Radial</ToggleGroupItem>
              <ToggleGroupItem value="tree">Tree</ToggleGroupItem>
              <ToggleGroupItem value="grid">Grid</ToggleGroupItem>
            </ToggleGroup>
          </div>
        </Panel>
        <Panel title="Tabs, badges and keys">
          <Tabs defaultValue="one">
            <TabsList aria-label="Sheet tabs"><TabsTrigger value="one">One</TabsTrigger><TabsTrigger value="two">Two</TabsTrigger><TabsTrigger value="three">Three</TabsTrigger></TabsList>
            <TabsContent value="one">First panel</TabsContent>
            <TabsContent value="two">Second panel</TabsContent>
            <TabsContent value="three">Third panel</TabsContent>
          </Tabs>
          <div className="mt-3 flex flex-wrap items-center gap-2" data-testid="ds-badges">
            <Badge>Neutral</Badge><Badge tone="accent">Accent</Badge><Badge tone="caution">Caution</Badge><Badge tone="danger">Danger</Badge>
            <Badge tone="category" hue="var(--ent-product)">Product</Badge>
            <span><Kbd>Ctrl</Kbd> + <Kbd>K</Kbd></span>
          </div>
        </Panel>
        <Panel title="Overlays">
          <div className="flex flex-wrap gap-2">
            <Menu>
              <MenuTrigger asChild><Button>Menu</Button></MenuTrigger>
              <MenuContent>
                <MenuItem onSelect={() => toast("Copied")}>Copy</MenuItem>
                <MenuItem>Rename</MenuItem>
                <MenuItem disabled>Delete (disabled)</MenuItem>
              </MenuContent>
            </Menu>
            <Popover>
              <PopoverTrigger asChild><Button>Popover</Button></PopoverTrigger>
              <PopoverContent>Popover content</PopoverContent>
            </Popover>
            <Dialog>
              <DialogTrigger asChild><Button>Dialog</Button></DialogTrigger>
              <DialogContent title="Sheet dialog" description="Focus is trapped here."><Button variant="primary">Confirm</Button></DialogContent>
            </Dialog>
            <Drawer>
              <DrawerTrigger asChild><Button>Drawer</Button></DrawerTrigger>
              <DrawerContent title="Sheet drawer">Drawer content</DrawerContent>
            </Drawer>
            <Button onClick={() => toast.success("Saved")}>Toast</Button>
          </div>
        </Panel>
        <Panel title="Data table" className="col-span-2">
          <DataTable caption="Declared sites" columns={COLUMNS} rows={SITES} rowKey={(r) => r.duns} sort={sort} onSortChange={setSort} selectedKeys={sel} onSelectionChange={setSel} maxHeight="12rem" />
        </Panel>
        <Panel title="List rows">
          <div className="flex flex-col gap-1" data-testid="ds-rows">
            <ListRow title="Heparin Sodium in 0.45% Sodium Chloride Injection, USP in Plastic Container with a very long name" meta="Hospira, Inc. · 2 stored versions" trailing={<Badge>v2</Badge>} />
            <ListRow title="Selected row" meta="Second line" selected />
            <ListRow title="Disabled row" meta="Second line" disabled />
            <ListRow href="#/design" title="Link row" meta="Renders as an anchor" />
          </div>
        </Panel>
        <Panel title="Key values and sections">
          <KeyValue items={[{ k: "DUNS", v: "100000001" }, { k: "FEI", v: "not stored" }]} />
          <Section title="Section" className="mt-3">Section body</Section>
        </Panel>
        <Panel title="States" className="col-span-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-3">
              <SkeletonRows rows={4} label="Loading sites" />
              <Skeleton className="w-1/3" />
              <ErrorBanner code="E_QUERY" message="The query failed." onRetry={() => undefined} onDismiss={() => undefined} />
              <PartialBanner nodes={3} relationships={12} />
            </div>
            <div className="flex flex-col gap-3">
              <EmptyState icon={<Layers size={24} />} title="Nothing here yet" description="No stored relationship matches this filter." actions={<Button>Clear filter</Button>} />
              <FixedStatement id="FS-14" testId="ds-fixed" />
            </div>
          </div>
        </Panel>
      </div>
      <DsToaster />
    </div>
  );
}
