"use client"

import * as React from "react"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Badge,
  Button,
  Checkbox,
  DemoDataLabel,
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
  Input,
  Modal,
  ModalClose,
  ModalContent,
  ModalDescription,
  ModalTitle,
  ModalTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Slider,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tag,
  Toast,
  ToastClose,
  ToastDescription,
  ToastTitle,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui"

/**
 * Interactive client showcase exercising every Halden Health design-system primitive.
 */
export function DesignShowcase() {
  const [sliderValue, setSliderValue] = React.useState([200])
  const [checked, setChecked] = React.useState(true)
  const [toastOpen, setToastOpen] = React.useState(false)
  const [tags, setTags] = React.useState(["Vegan", "Gluten-free", "Grade A"])

  /**
   * Removes a tag chip from the local filter-tag demo list.
   */
  function handleRemoveTag(label: string) {
    setTags((prev) => prev.filter((item) => item !== label))
  }

  return (
    <TooltipProvider>
      <div className="space-y-10">
        <section className="space-y-4 rounded-lg border border-border bg-surface p-6">
          <h2 className="text-base font-semibold text-ink">
            Buttons, Badges, Tags & Demo Label
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary">Primary action</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger" size="sm">
              Danger
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="gradeA">Grade A · Strong</Badge>
            <Badge variant="gradeB">Grade B · Moderate</Badge>
            <Badge variant="gradeC">Grade C · Early</Badge>
            <Badge variant="accent">200 mg / serving</Badge>
            <Badge variant="danger">Under-dosed (&lt;50%)</Badge>
            <DemoDataLabel />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {tags.map((item) => (
              <Tag
                key={item}
                removable
                onRemove={() => handleRemoveTag(item)}
              >
                {item}
              </Tag>
            ))}
          </div>
        </section>

        <section className="grid gap-6 rounded-lg border border-border bg-surface p-6 md:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-ink">
              Inputs, Select, Checkbox & Slider
            </h2>
            <Input
              label="Batch code lookup"
              placeholder="e.g. HL-2026-041"
              hint="Printed on the bottom of your bottle."
            />
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-ink">
                Delivery cadence
              </span>
              <Select defaultValue="30">
                <SelectTrigger aria-label="Delivery cadence">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="30">Every 30 days</SelectItem>
                  <SelectItem value="60">Every 60 days</SelectItem>
                  <SelectItem value="90">Every 90 days</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Checkbox
              checked={checked}
              onCheckedChange={(value) => setChecked(Boolean(value))}
              label="I consent to health data use for personalized matching"
            />
          </div>

          <div className="space-y-4">
            <h2 className="text-base font-semibold text-ink">
              Monospace Dose Scale & Skeleton
            </h2>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-secondary">Target elemental dose</span>
                <span className="tabular-nums-mono font-medium text-ink">
                  {sliderValue[0]} mg
                </span>
              </div>
              <Slider
                value={sliderValue}
                onValueChange={setSliderValue}
                min={50}
                max={400}
                step={25}
                aria-label="Target elemental dose"
              />
            </div>
            <div className="space-y-2 pt-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-lg border border-border bg-surface p-6">
          <h2 className="text-base font-semibold text-ink">
            Overlays: Tooltip, Modal, Drawer & Toast
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="secondary" size="sm">
                  Hover for study note
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                Magnesium glycinate 200 mg matches the typical clinical trial
                range (150-300 mg).
              </TooltipContent>
            </Tooltip>

            <Modal>
              <ModalTrigger asChild>
                <Button variant="secondary" size="sm">
                  Open modal
                </Button>
              </ModalTrigger>
              <ModalContent>
                <ModalTitle>Batch certificate HL-2026-041</ModalTitle>
                <ModalDescription>
                  Purity: 99.4% · Heavy metals: Pass · Potency vs label: 101%.
                </ModalDescription>
                <div className="mt-5 flex justify-end">
                  <ModalClose asChild>
                    <Button variant="primary" size="sm">
                      Close
                    </Button>
                  </ModalClose>
                </div>
              </ModalContent>
            </Modal>

            <Drawer>
              <DrawerTrigger asChild>
                <Button variant="outline" size="sm">
                  Open side drawer
                </Button>
              </DrawerTrigger>
              <DrawerContent>
                <div className="flex items-start justify-between border-b border-border pb-4">
                  <div>
                    <DrawerTitle>Side cart preview</DrawerTitle>
                    <DrawerDescription>
                      420px desktop drawer shell
                    </DrawerDescription>
                  </div>
                  <DrawerClose asChild>
                    <Button variant="ghost" size="sm">
                      Close
                    </Button>
                  </DrawerClose>
                </div>
                <p className="mt-6 text-sm text-ink-secondary">
                  Cart items, regimen bundles, and interaction checks will
                  render here.
                </p>
              </DrawerContent>
            </Drawer>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => setToastOpen(true)}
            >
              Show toast
            </Button>
          </div>
        </section>

        <section className="grid gap-6 rounded-lg border border-border bg-surface p-6 md:grid-cols-2">
          <div>
            <h2 className="mb-3 text-base font-semibold text-ink">Tabs</h2>
            <Tabs defaultValue="formula">
              <TabsList>
                <TabsTrigger value="formula">Formula</TabsTrigger>
                <TabsTrigger value="evidence">Evidence</TabsTrigger>
                <TabsTrigger value="safety">Safety</TabsTrigger>
              </TabsList>
              <TabsContent value="formula">
                <p className="tabular-nums-mono text-xs text-ink-secondary">
                  Magnesium (as glycinate): 200 mg (100% of study dose)
                </p>
              </TabsContent>
              <TabsContent value="evidence">
                <p className="text-xs text-ink-secondary">
                  Grade B · Moderate evidence from smaller controlled trials.
                </p>
              </TabsContent>
              <TabsContent value="safety">
                <p className="text-xs text-ink-secondary">
                  Consult a clinician if you have impaired renal function.
                </p>
              </TabsContent>
            </Tabs>
          </div>

          <div>
            <h2 className="mb-3 text-base font-semibold text-ink">Accordion</h2>
            <Accordion type="single" collapsible>
              <AccordionItem value="item-1">
                <AccordionTrigger>
                  Why magnesium glycinate instead of oxide?
                </AccordionTrigger>
                <AccordionContent>
                  Glycinate offers higher bioavailability and gentler digestion
                  than magnesium oxide.
                </AccordionContent>
              </AccordionItem>
              <AccordionItem value="item-2">
                <AccordionTrigger>
                  Can I skip or cancel a subscription anytime?
                </AccordionTrigger>
                <AccordionContent>
                  Yes. Skip, pause, swap, and cancel are one or two taps from
                  your account page.
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>
        </section>

        <Toast open={toastOpen} onOpenChange={setToastOpen}>
          <div>
            <ToastTitle>Design system toast</ToastTitle>
            <ToastDescription>
              Notifications confirm cart and subscription updates.
            </ToastDescription>
          </div>
          <ToastClose />
        </Toast>
      </div>
    </TooltipProvider>
  )
}
