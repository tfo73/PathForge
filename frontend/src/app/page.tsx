"use client";

import { MotionConfig } from "framer-motion";
import { Navbar } from "@/components/landing/Navbar";
import { HeroSection } from "@/components/landing/HeroSection";
import { FeatureStrip } from "@/components/landing/FeatureStrip";
import { HowItWorksSection } from "@/components/landing/HowItWorksSection";
import { AgenticAISection } from "@/components/landing/AgenticAISection";
import { AdaptiveInterviewSection } from "@/components/landing/AdaptiveInterviewSection";
import { AboutSection } from "@/components/landing/AboutSection";
import { Footer } from "@/components/landing/Footer";

export default function Home() {
  return (
    <MotionConfig reducedMotion="user">
      <div className="relative flex min-h-dvh flex-col bg-canvas">
        <Navbar />
        <main id="ana-icerik" tabIndex={-1} className="flex flex-1 flex-col">
          <HeroSection />
          <FeatureStrip />
          <HowItWorksSection />
          <AgenticAISection />
          <AdaptiveInterviewSection />
          <AboutSection />
        </main>
        <Footer />
      </div>
    </MotionConfig>
  );
}
