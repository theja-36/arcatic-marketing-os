import { BookOpen, CalendarDays, Newspaper, ChartNoAxesCombined, House, LifeBuoy, Megaphone, MessagesSquare, Palette, PenTool, Settings, type LucideIcon } from "lucide-react";

/**
 * Information architecture. Each section maps to existing, working routes; nothing here is an empty destination.
 * (Community has an inbox, saved replies and a capability matrix, but no provider reads comments yet — docs/28 §2 and the in-page notice say so.)
 */
export interface NavCtx { ws: string; brand: string | null }
export interface Tab { label: string; href: (c: NavCtx) => string; match: RegExp }
export interface Section { key: string; label: string; icon: LucideIcon; href: (c: NavCtx) => string; match: RegExp; needsBrand: boolean; tabs?: Tab[]; group?: "make" | "grow" | "settings" }

const b = (seg: string) => (c: NavCtx) => `/w/${c.ws}/b/${c.brand}/${seg}`;
const w = (seg: string) => (c: NavCtx) => `/w/${c.ws}${seg}`;

export const SECTIONS: Section[] = [
  { key: "home", label: "Home", icon: House, href: w(""), match: /^\/w\/[^/]+\/?$/, needsBrand: false },
  { key: "brief", label: "Daily brief", icon: Newspaper, href: b("brief"), match: /\/b\/[^/]+\/brief/, needsBrand: true },
  { key: "brand", label: "Brand", icon: Palette, href: b("kit"), match: /\/b\/[^/]+\/(kit|onboarding)/, needsBrand: true, tabs: [
    { label: "Brand Kit", href: b("kit"), match: /\/kit/ }, { label: "Set-up wizard", href: b("onboarding"), match: /\/onboarding/ },
  ] },
  { key: "knowledge", label: "Knowledge", icon: BookOpen, href: b("knowledge"), match: /\/b\/[^/]+\/knowledge/, needsBrand: true },
  { key: "campaigns", label: "Campaigns", icon: Megaphone, href: b("campaigns"), match: /\/b\/[^/]+\/(strategy|campaigns|planner)/, needsBrand: true, group: "make", tabs: [
    { label: "Campaigns", href: b("campaigns"), match: /\/campaigns/ }, { label: "Strategy", href: b("strategy"), match: /\/strategy/ }, { label: "Planner", href: b("planner"), match: /\/planner/ },
  ] },
  { key: "studio", label: "Studio", icon: PenTool, href: b("content"), match: /(\/b\/[^/]+\/(create|content|review|repurpose|videos|projects)|\/w\/[^/]+\/media)/, needsBrand: true, group: "make", tabs: [
    { label: "Content", href: b("content"), match: /\/content/ }, { label: "Create", href: b("create"), match: /\/create/ }, { label: "Review", href: b("review"), match: /\/review/ },
    { label: "Repurpose", href: b("repurpose"), match: /\/repurpose/ }, { label: "Videos", href: b("videos"), match: /\/videos/ }, { label: "Projects", href: b("projects"), match: /\/projects/ },
    { label: "Media library", href: w("/media"), match: /\/media/ },
  ] },
  { key: "calendar", label: "Calendar", icon: CalendarDays, href: b("calendar"), match: /\/b\/[^/]+\/calendar/, needsBrand: true, group: "make" },
  { key: "community", label: "Community", icon: MessagesSquare, href: b("community"), match: /\/b\/[^/]+\/community/, needsBrand: true, group: "grow" },
  { key: "insights", label: "Insights", icon: ChartNoAxesCombined, href: b("analytics"), match: /\/b\/[^/]+\/(analytics|insights|seo|ads)/, needsBrand: true, group: "grow", tabs: [
    { label: "Analytics", href: b("analytics"), match: /\/analytics/ }, { label: "Insights", href: b("insights"), match: /\/insights/ }, { label: "SEO", href: b("seo"), match: /\/seo/ }, { label: "Ads", href: b("ads"), match: /\/ads/ },
  ] },
  { key: "services", label: "Services", icon: LifeBuoy, href: b("services"), match: /\/b\/[^/]+\/services/, needsBrand: true, group: "grow" },
  { key: "settings", label: "Settings", icon: Settings, href: w("/settings/channels"), match: /\/w\/[^/]+\/(settings|jobs|brands)/, needsBrand: false, group: "settings", tabs: [
    { label: "Channels", href: w("/settings/channels"), match: /\/settings\/channels/ }, { label: "AI", href: w("/settings/ai"), match: /\/settings\/ai/ }, { label: "Integrations", href: w("/settings/integrations"), match: /\/settings\/integrations/ },
    { label: "Ad accounts", href: w("/settings/ads"), match: /\/settings\/ads/ }, { label: "Team", href: w("/settings/members"), match: /\/settings\/members/ },
    { label: "API keys", href: w("/settings/api-keys"), match: /\/settings\/api-keys/ }, { label: "Billing", href: w("/settings/billing"), match: /\/settings\/billing/ },
    { label: "Brands", href: w("/brands"), match: /\/brands/ }, { label: "Activity", href: w("/jobs"), match: /\/jobs/ },
    { label: "Audit log", href: w("/settings/audit"), match: /\/settings\/audit/ },
  ] },
];

export const sectionFor = (path: string) => SECTIONS.find((s) => s.key !== "home" && s.match.test(path)) ?? (SECTIONS[0]!.match.test(path) ? SECTIONS[0]! : undefined);
export const brandFromPath = (path: string) => /\/b\/([^/]+)/.exec(path)?.[1] ?? null;
