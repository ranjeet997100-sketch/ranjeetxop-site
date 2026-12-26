"use client";

import { FormEvent, useState } from "react";
import {
  CheckCircle2,
  Globe,
  Linkedin,
  Mail,
  MapPin,
  Send,
} from "lucide-react";

export default function ContactSection() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState("Equity Research / Valuation");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;
    setSubmitted(true);
  }

  return (
    <section
      id="contact"
      className="border-t border-slate-200/80 bg-white py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-12">
          {/* Left Info */}
          <div className="lg:col-span-5">
            <p className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-emerald-700">
              <Mail className="h-3.5 w-3.5" />
              Contact
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
              Let&apos;s Connect
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-600">
              Whether you&apos;re hiring for Equity Research, Corporate Finance,
              or FinTech Strategy roles — or want to discuss a valuation model
              — feel free to reach out.
            </p>

            <div className="mt-8 space-y-4">
              <a
                href="mailto:hello@ranjeetxop.in"
                className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-slate-50/80 p-4 transition-colors hover:border-emerald-300 hover:bg-emerald-50/40"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-950 text-emerald-400">
                  <Mail className="h-4.5 w-4.5" />
                </span>
                <div>
                  <p className="text-xs font-medium text-slate-500">Email</p>
                  <p className="font-mono text-sm font-semibold text-slate-950">
                    hello@ranjeetxop.in
                  </p>
                </div>
              </a>

              <a
                href="https://ranjeetxop.in"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-slate-50/80 p-4 transition-colors hover:border-slate-300"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-950 text-emerald-400">
                  <Globe className="h-4.5 w-4.5" />
                </span>
                <div>
                  <p className="text-xs font-medium text-slate-500">Website</p>
                  <p className="font-mono text-sm font-semibold text-slate-950">
                    https://ranjeetxop.in
                  </p>
                </div>
              </a>

              <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-950 text-emerald-400">
                  <MapPin className="h-4.5 w-4.5" />
                </span>
                <div>
                  <p className="text-xs font-medium text-slate-500">Location</p>
                  <p className="text-sm font-semibold text-slate-950">
                    India · Open to Remote &amp; Relocation
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <a
                href="https://www.linkedin.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
              >
                <Linkedin className="h-4 w-4 text-sky-700" />
                LinkedIn Profile
              </a>
            </div>
          </div>

          {/* Right Form */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 sm:p-8">
              {submitted ? (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <CheckCircle2 className="h-6 w-6" />
                  </span>
                  <h3 className="mt-4 text-xl font-bold text-slate-950">
                    Message Ready to Send
                  </h3>
                  <p className="mt-2 max-w-md text-sm text-slate-600">
                    Thanks, <span className="font-semibold text-slate-900">{name}</span>.
                    Your inquiry regarding{" "}
                    <span className="font-semibold text-slate-900">{topic}</span>{" "}
                    has been captured. You can also email directly at{" "}
                    <a
                      href={`mailto:hello@ranjeetxop.in?subject=${encodeURIComponent(
                        `[${topic}] Message from ${name}`
                      )}&body=${encodeURIComponent(message)}`}
                      className="font-semibold text-emerald-700 underline"
                    >
                      hello@ranjeetxop.in
                    </a>
                    .
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitted(false);
                      setName("");
                      setEmail("");
                      setMessage("");
                    }}
                    className="mt-6 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Send Another Note
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="contact-name"
                        className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                      >
                        Your Name
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g., Priya Verma"
                        className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="contact-email"
                        className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                      >
                        Work Email
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="contact-topic"
                      className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                    >
                      Topic
                    </label>
                    <select
                      id="contact-topic"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                    >
                      <option>Equity Research / Valuation</option>
                      <option>FinTech Strategy &amp; Product Role</option>
                      <option>Financial Modeling Collaboration</option>
                      <option>General Inquiry</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="contact-message"
                      className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                    >
                      Message
                    </label>
                    <textarea
                      id="contact-message"
                      rows={4}
                      required
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Share details about the opportunity, project, or valuation discussion..."
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                    />
                  </div>

                  <button
                    type="submit"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-slate-800 sm:w-auto"
                  >
                    <Send className="h-4 w-4 text-emerald-400" />
                    Send Message
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
