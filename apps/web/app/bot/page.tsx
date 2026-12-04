import { notFound } from "next/navigation";
import { botContact } from "../../lib/bot-contact";
import { botUserAgent, MAX_CRAWL_DELAY_S, publicSiteUrl } from "@arcatic/core";
import { Wordmark } from "@/components/art/Muggu";
import { Spot } from "@/components/art/Spots";

export const metadata = { title: "ArcaticBot · Arcatic", description: "What ArcaticBot reads, how it behaves and how to keep it off your site." };

/**
 * The address in ArcaticBot's user agent. Public, and needs no database or session.
 * Everything said here must stay true of packages/core/src/web: change them together.
 * It is not published until BOT_CONTACT_EMAIL holds an address: a placeholder or nothing gives "not found".
 */
export default function BotPage() {
  const agent = botUserAgent(process.env.PUBLIC_SITE_URL);
  const home = publicSiteUrl(process.env.PUBLIC_SITE_URL);
  const contact = botContact(process.env.BOT_CONTACT_EMAIL);
  if (!contact) notFound();
  const heading = "mt-10 font-display text-xl font-medium";
  const text = "mt-2 text-[15px] leading-relaxed text-[var(--text-muted)]";
  const code = "mt-3 whitespace-pre-wrap break-words rounded-[12px] bg-[var(--surface)] p-4 font-mono text-[13px] shadow-[inset_0_0_0_1px_var(--border)]";

  return (
    <main id="main" className="mx-auto max-w-2xl px-6 py-10">
      <Wordmark />
      <div className="mt-12 flex items-center gap-5">
        <Spot name="magnifier" className="h-20 w-28 shrink-0" />
        <h1 className="font-display text-[36px] font-medium tracking-[-0.02em]">ArcaticBot</h1>
      </div>
      <p className={text}>ArcaticBot is how Arcatic Marketing OS reads public web pages for the people who use it. It identifies itself with this user agent:</p>
      <pre className={code}>{agent}</pre>

      <h2 className={heading}>What it reads</h2>
      <p className={text}>Only addresses that someone using Arcatic asks it to read:</p>
      <ul className={`${text} list-disc pl-5`}>
        <li>their own website, to draft a description of their business;</li>
        <li>a page or site they add as reference material, which they can ask to have read again on a schedule;</li>
        <li>a competitor's public pages that they ask it to analyse;</li>
        <li>an image they add to their media library by its address.</li>
      </ul>
      <p className={text}>It does not sign in, send cookies or passwords, fill in forms or search the web on its own. What it reads is kept for the account that asked for it.</p>

      <h2 className={heading}>robots.txt</h2>
      <p className={text}>
        Your robots.txt is checked before anything is read. The rules for <code>ArcaticBot</code> apply, or the rules for <code>*</code> when there are none for it.
        A missing file means the site may be read. If the file can't be checked, because the server fails or asks us to slow down, nothing is read.
      </p>

      <h2 className={heading}>How fast it goes</h2>
      <p className={text}>
        It leaves at least one second between the pages it reads from one site, and follows a <code>Crawl-delay</code> of up to {MAX_CRAWL_DELAY_S} seconds.
        If you ask for a longer delay than that, it reads nothing.
      </p>

      <h2 className={heading}>Keeping it off your site</h2>
      <p className={text}>Add this to the robots.txt of your site:</p>
      <pre className={code}>{"User-agent: ArcaticBot\nDisallow: /"}</pre>
      <p className={text}>To close only part of the site, name that path instead of <code>/</code>.</p>

      <h2 className={heading}>Contact</h2>
      <p className={text}>Questions, complaints or a request to stop: <a className="font-medium text-[var(--accent-ink)] underline" href={`mailto:${contact}`}>{contact}</a></p>
      <p className={text}>This page is at <a className="font-medium text-[var(--accent-ink)] underline" href={`${home}/bot`}>{home}/bot</a>.</p>
    </main>
  );
}
