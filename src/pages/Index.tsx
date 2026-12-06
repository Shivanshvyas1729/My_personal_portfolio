import Navbar from "@/components/portfolio/Navbar";
import Hero from "@/components/portfolio/Hero";
import Projects from "@/components/portfolio/Projects";
import Skills from "@/components/portfolio/Skills";
import Services from "@/components/portfolio/Services";
import About from "@/components/portfolio/About";
import Experience from "@/components/portfolio/Experience";
import Education from "@/components/portfolio/Education";
import Contact from "@/components/portfolio/Contact";
import Footer from "@/components/portfolio/Footer";
import SEO from "@/components/portfolio/SEO";
import EffectsStage from "@/components/effects/EffectsStage";
import { useCMSData } from "@/context/CMSContext";
import { resolveEffectiveThemeSettings } from "@/data/portfolioData";

const Index = () => {
  const settings = useCMSData((d) => d.settings);
  const effectiveTheme = resolveEffectiveThemeSettings(settings);

  return (
    <div className="min-h-dvh bg-background w-full overflow-x-clip flex flex-col relative">
      <SEO />
      <Navbar />
      <main>
        <Hero />
        <Projects />
        <Skills />
        <Services />
        <About />
        <Experience />
        <Education />
        <Contact />
      </main>
      <Footer />
      <EffectsStage
        backgroundEffect="none"
        cursorEffect={settings?.cursorEffect}
        filmGrainEnabled={settings?.filmGrainEnabled}
        accentColor={effectiveTheme.accentColor}
        intensity={settings?.effectIntensity}
      />
    </div>
  );
};

export default Index;
