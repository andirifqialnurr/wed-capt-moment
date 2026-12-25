import { InvitationHero, InvitationSections } from "@/components/invitation";
import { Header, Footer } from "@/components/site-shell";
import { MusicControl } from "@/components/music";

export default function Home() {
  return <><Header/><main id="main"><InvitationHero/><InvitationSections/></main><Footer/><MusicControl/></>;
}
