"use client";
import { notFound } from "next/navigation";
import { useState } from "react";
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, Field, Input, Kbd, Metric, PageHeader, ProgressBar, Segmented, Select, Skeleton, Textarea } from "@arcatic/ui";
import { DoorstepScene } from "@/components/art/Doorstep";
import { MugguLoader, MugguTrack, Wordmark } from "@/components/art/Muggu";
import { SPOT_NAMES, Spot } from "@/components/art/Spots";
import { celebrate } from "@/components/art/Celebrate";
import { ThemeToggle } from "@/components/shell/ThemeToggle";

/** Every illustration and primitive on one page, for design review. Only in the local demo build. */
export default function StyleGuide() {
  if (process.env.NEXT_PUBLIC_LOCAL_DEMO !== "1") notFound();
  const [view, setView] = useState<"month" | "agenda" | "queue">("month");
  return (
    <main id="main" className="mx-auto max-w-[1200px] space-y-10 px-8 py-10">
      <div className="flex items-center justify-between"><Wordmark /><ThemeToggle /></div>
      <PageHeader eyebrow="Design review" title="Arcatic style guide" description="The festive doorstep: warm paper by day, lamps lit by night." art={<Spot name="lamps" />}
        actions={<><Button variant="secondary">Secondary</Button><Button onClick={(e) => celebrate({ x: e.clientX, y: e.clientY })}>Celebrate</Button></>} />
      <Card className="overflow-hidden p-0"><DoorstepScene className="h-[300px] w-full" /></Card>
      <section className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-6">
        {SPOT_NAMES.map((n) => (
          <Card key={n} className="flex flex-col items-center gap-2 p-4">
            <Spot name={n} className="h-28 w-40" />
            <span className="text-xs text-[var(--text-subtle)]">{n}</span>
          </Card>
        ))}
      </section>
      <section className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader title="Buttons and badges" action={<a className="font-medium text-[var(--accent-ink)]" href="#">Link →</a>} />
          <div className="flex flex-wrap gap-2"><Button>Primary</Button><Button variant="secondary">Secondary</Button><Button variant="soft">Soft</Button><Button variant="ghost">Ghost</Button><Button variant="danger">Danger</Button><Button size="sm">Small</Button><Button size="lg">Large</Button><Button disabled>Disabled</Button></div>
          <div className="mt-4 flex flex-wrap gap-2"><Badge>Draft</Badge><Badge tone="accent">In review</Badge><Badge tone="success">Approved</Badge><Badge tone="warning">Changes asked</Badge><Badge tone="danger">Failed</Badge><Badge tone="info">Scheduled</Badge></div>
          <div className="mt-4 flex items-center gap-3"><Avatar name="Ravi Kumar" /><Avatar name="Sara" /><Avatar name="Annapurna Tiffins" size={40} /><Kbd>⌘</Kbd><Kbd>K</Kbd><MugguLoader /></div>
        </Card>
        <Card>
          <CardHeader title="Form" description="Every control shares one look" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Campaign name" hint="Shown to your team only"><Input placeholder="Karthika Deepam week" /></Field>
            <Field label="Channel"><Select defaultValue="ig"><option value="ig">Instagram</option><option value="fb">Facebook</option></Select></Field>
            <Field label="Brief" className="sm:col-span-2" error="Add at least one sentence"><Textarea aria-invalid placeholder="What is this campaign for?" /></Field>
          </div>
          <div className="mt-4 flex items-center gap-4"><Segmented label="View" value={view} onChange={setView} options={[{ value: "month", label: "Month" }, { value: "agenda", label: "Agenda" }, { value: "queue", label: "Queue" }]} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" defaultChecked /> Plans</label></div>
        </Card>
        <Card>
          <CardHeader title="Karthika Deepam campaign" action={<a className="font-medium text-[var(--accent-ink)]" href="#">Open →</a>} />
          <MugguTrack done={3} stages={[{ label: "Planned", count: 12 }, { label: "Drafted", count: 9 }, { label: "Approved", count: 7 }, { label: "Scheduled", count: 4 }, { label: "Published", count: 0 }]} />
          <div className="mt-6 grid grid-cols-3 gap-4"><Metric label="Reach" value="18,240" hint="+14% vs Oct" /><Metric label="Engagement" value="1,312" sample /><Metric label="Visits" value="842" /></div>
          <div className="mt-6 space-y-2"><ProgressBar value={62} label="Credits" /><ProgressBar value={30} tone="success" /><Skeleton className="h-10" /></div>
        </Card>
        <EmptyState art={<Spot name="kites" />} title="No campaigns yet" body="A campaign plans a few weeks of posts around one goal, like a festival offer or a new menu." action={<Button>New campaign</Button>} />
      </section>
    </main>
  );
}
