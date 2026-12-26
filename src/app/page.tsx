import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import ExperienceSection from "@/components/ExperienceSection";
import CertificationsSection from "@/components/CertificationsSection";
import DcfValuationLab from "@/components/DcfValuationLab";
import ContactSection from "@/components/ContactSection";
import Footer from "@/components/Footer";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar />
      <main>
        <Hero />
        <ExperienceSection />
        <CertificationsSection />
        <DcfValuationLab />
        <ContactSection />
      </main>
      <Footer />
    </div>
  );
}
