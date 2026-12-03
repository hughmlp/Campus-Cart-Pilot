import { Link } from 'wouter';
import { ArrowUpRight, Check, LockKeyhole, ShoppingBag } from 'lucide-react';
import { useGetCampusCartConfig } from '@workspace/api-client-react';
import { PilotShell, SectionLabel } from '@/components/pilot-shell';

export default function Home() {
  const config = useGetCampusCartConfig();
  return <PilotShell>
    <div className="mx-auto max-w-[1180px] px-5 pt-12 md:px-10 md:pt-20">
      <div className="grid items-center gap-12 lg:grid-cols-[1.06fr_.94fr] lg:gap-20">
        <div className="page-enter">
          <SectionLabel>A SMALL STUDY ABOUT A BIG EVERYDAY TASK</SectionLabel>
          <h1 className="display max-w-[680px] text-[clamp(3.9rem,7.5vw,7.8rem)]">The thing you need, <em className="font-normal text-[#bd9154]">off your mind.</em></h1>
          <p className="mt-8 max-w-[490px] text-lg leading-[1.65] text-muted-foreground">Tell us what you’re looking for. Campus Cart helps us understand how a simpler shopping request might work for campus life.</p>
          <div className="mt-9 flex flex-wrap items-center gap-4 text-sm font-semibold"><span className="flex items-center gap-2"><Check size={16} className="text-[#ac8247]"/> Takes a few minutes</span><span className="flex items-center gap-2"><Check size={16} className="text-[#ac8247]"/> No order placed</span></div>
        </div>
        <div className="page-enter relative lg:pl-6" style={{animationDelay: '.1s'}}>
          <div className="absolute -right-4 -top-5 hidden size-28 rounded-full border border-[#d0ac70]/45 lg:block"/>
          <div className="relative overflow-hidden rounded-[30px] border border-[#d8c9ae] bg-[#f0e6d1] p-5 shadow-[0_28px_80px_-45px_rgba(25,55,86,.5)] sm:p-8">
            <div className="absolute -right-20 -top-28 size-72 rounded-full border-[38px] border-[#e0cba6]/50"/>
            <div className="relative mb-9 flex items-center justify-between"><span className="mono text-[10px] font-bold text-[#826a48]">01 / GET STARTED</span><span className="grid size-11 place-items-center rounded-full bg-[#173657] text-[#eed6a6]"><ShoppingBag size={19}/></span></div>
            <h2 className="display relative max-w-[330px] text-4xl sm:text-5xl">Imagine a better errand.</h2>
            <p className="relative mt-5 text-sm leading-relaxed text-[#625f55]">This is a research pilot for Notre Dame students and staff. Sign in with your Google account and your @nd.edu email, and you are in.</p>
            <Link href="/sign-in" data-testid="button-google-signin" className="btn-primary lift relative mt-8 flex w-full items-center justify-center gap-3"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#fff" d="M44.5 20H24v8.5h11.8C34.7 33.9 30.1 37 24 37c-7.2 0-13-5.8-13-13s5.8-13 13-13c3.1 0 5.9 1.1 8.1 2.9l6-6C34.6 4.1 29.6 2 24 2 11.8 2 2 11.8 2 24s9.8 22 22 22c11 0 21-8 21-22 0-1.3-.2-2.7-.5-4Z"/></svg> Continue with Google</Link>
            <p className="relative mt-3 text-center text-xs text-[#68635a]">Only @nd.edu accounts can take part.</p>
            <p className="relative mt-6 text-center text-xs text-[#68635a]">New or returning, the same button works.</p>
          </div>
        </div>
      </div>
      <div className="mt-24 grid border-t border-border md:grid-cols-[.8fr_1.2fr] md:gap-16 md:pt-11">
        <div className="pt-10 md:pt-0"><SectionLabel>WHY THIS EXISTS</SectionLabel><h2 className="display max-w-sm text-4xl md:text-5xl">A small request can tell us a lot.</h2></div>
        <div className="grid gap-6 py-8 sm:grid-cols-2 md:py-0"><div className="border-l-2 border-[#be9557] pl-5"><h3 className="font-bold">Your actual needs</h3><p className="mt-2 text-sm leading-relaxed text-muted-foreground">Describe an item, a preferred merchant if you have one, and your maximum total budget including taxes and fees.</p></div><div className="border-l-2 border-[#be9557] pl-5"><h3 className="font-bold">A safer way to learn</h3><p className="mt-2 text-sm leading-relaxed text-muted-foreground">We record requests for research. The prototype does not buy anything, place orders, or charge cards.</p></div></div>
      </div>
      <div className="mt-16 grid gap-8 rounded-[28px] bg-primary p-7 text-primary-foreground md:grid-cols-[1fr_auto] md:items-center md:p-12">
        <div><span className="mono text-[10px] text-[#ddbc83]">CLEAR BY DESIGN</span><h2 className="display mt-3 text-3xl md:text-4xl">Know what happens next.</h2><p className="mt-3 max-w-[670px] text-sm leading-relaxed text-[#d5dce2]">You’ll review your request before it’s recorded. If card setup is available, it’s an optional, separate test-mode step with explicit consent. No purchase or charge will be made in this session.</p></div><Link href="/sign-in" data-testid="link-pilot-sign-in" className="inline-flex items-center gap-2 text-sm font-bold text-[#e9c27f]">Already have an account <ArrowUpRight size={17}/></Link>
      </div>
      <div className="mt-8 flex items-center gap-3 text-xs text-muted-foreground"><LockKeyhole size={15}/><span data-testid="text-capabilities">{config.data?.audioEnabled ? 'Voice and typing available' : 'Typing available · Voice unavailable for this pilot'}. {config.data?.cardSetupEnabled ? 'Optional test-mode card setup available.' : 'Card setup currently unavailable.'}</span></div>
    </div>
  </PilotShell>;
}