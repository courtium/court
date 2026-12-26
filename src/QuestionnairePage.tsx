import { useState } from "react"
import { ThemeToggle } from "./Theme"
import "./questionnaire.css"

export type QuestionnaireQuestion = {
  id: string
  text: string
  complete: boolean
  content: React.ReactNode
}

export type QuestionnaireSection = {
  title: string
  questions: QuestionnaireQuestion[]
}

export function QuestionnairePage({
  firstName,
  planName,
  sections,
  saveStatus,
  onReview,
  onLater,
  onSignOut,
}: {
  firstName: string
  planName?: string
  sections: QuestionnaireSection[]
  saveStatus: "idle" | "saving" | "saved" | "error"
  onReview: () => void
  onLater: () => void
  onSignOut: () => void
}) {
  const [openSections, setOpenSections] = useState<number[]>([])
  const total = sections.reduce((sum, section) => sum + section.questions.length, 0)
  const answered = sections.reduce(
    (sum, section) => sum + section.questions.filter((question) => question.complete).length,
    0,
  )
  const remaining = total - answered
  const firstIncomplete = sections.findIndex((section) => section.questions.some((question) => !question.complete))

  const continueQuestionnaire = () => {
    if (firstIncomplete === -1) {
      onReview()
      return
    }
    setOpenSections((current) => current.includes(firstIncomplete) ? current : [...current, firstIncomplete])
    document.getElementById(`questionnaire-section-${firstIncomplete}`)?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  return (
    <div className="questionnaire-page">
      <header className="questionnaire-bar">
        <div className="questionnaire-wrap">
          <span className="questionnaire-brand">Courtium</span>
          {firstName && <span className="questionnaire-member">{firstName}</span>}
          {planName && <span className="questionnaire-tier">{planName}</span>}
          <ThemeToggle />
          <button type="button" className="questionnaire-signout" onClick={onSignOut} disabled={saveStatus === "saving"}>Sign out</button>
        </div>
      </header>
      <main>
        <div className="questionnaire-wrap questionnaire-top">
          <h1>Welcome{firstName ? `, ${firstName}` : ""}.</h1>
          <p className="questionnaire-lead">
            {remaining
              ? "Complete your questionnaire so we can commence a partner search for you. Your answers help tailor our search for the best fit."
              : "Your questionnaire is complete. Review your answers, then save them."}
          </p>
          <div className="questionnaire-progress">
            <p>{remaining ? `${answered} of ${total} questions answered.` : `All ${total} questions answered.`}</p>
            <div className="questionnaire-segments" role="progressbar" aria-label="Questions answered" aria-valuemin={0} aria-valuemax={total} aria-valuenow={answered}>
              {sections.map((section) => (
                <span key={section.title}><i style={{ width: `${section.questions.length ? section.questions.filter((question) => question.complete).length / section.questions.length * 100 : 0}%` }} /></span>
              ))}
            </div>
          </div>
          <div className="questionnaire-actions">
            <button type="button" className="questionnaire-button" onClick={continueQuestionnaire} disabled={saveStatus === "saving"}>
              {remaining ? `${answered ? "Continue" : "Start"}: ${sections[firstIncomplete].title}` : "Review your answers"}
            </button>
            <button type="button" className="questionnaire-button questionnaire-button-outline" onClick={onLater} disabled={saveStatus === "saving"}>Do it later</button>
          </div>
          <p className="questionnaire-save-status" role="status" aria-live="polite">
            {saveStatus === "saving" ? "Saving your answers…" : saveStatus === "saved" ? "Your progress is saved." : saveStatus === "error" ? "We couldn't save your progress. Try changing an answer or saving again." : "Your progress can be saved and resumed later."}
          </p>
        </div>
        <div className="questionnaire-wrap questionnaire-grid">
          <section aria-labelledby="questionnaire-title">
            <h2 id="questionnaire-title">Values questionnaire</h2>
            <p className="questionnaire-note">Open a section to answer. Follow-up questions appear when they apply.</p>
            <ul className="questionnaire-sections">
              {sections.map((section, index) => {
                const count = section.questions.filter((question) => question.complete).length
                const completed = count === section.questions.length
                const open = openSections.includes(index)
                return (
                  <li key={section.title} id={`questionnaire-section-${index}`}>
                    <button
                      type="button"
                      className="questionnaire-section-heading"
                      aria-expanded={open}
                      aria-controls={`questionnaire-panel-${index}`}
                      onClick={() => setOpenSections((current) => open ? current.filter((value) => value !== index) : [...current, index])}
                    >
                      <span className="questionnaire-section-title">{section.title}</span>
                      <span className={`questionnaire-section-status${completed ? " is-complete" : ""}`}>
                        {completed ? "Complete" : count ? `${count} of ${section.questions.length} answered` : `Not started, ${section.questions.length} ${section.questions.length === 1 ? "question" : "questions"}`}
                      </span>
                      <span className="questionnaire-section-progress"><i style={{ width: `${section.questions.length ? count / section.questions.length * 100 : 0}%` }} /></span>
                    </button>
                    <div className="questionnaire-panel" id={`questionnaire-panel-${index}`} hidden={!open}>
                      {section.questions.map((question) => (
                        <fieldset key={question.id}>
                          <legend>{question.text}</legend>
                          {question.content}
                        </fieldset>
                      ))}
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
          <aside className="questionnaire-side">
            <h2>Your journey</h2>
            <ol>
              <li className="is-done"><span className="questionnaire-dot">✓</span><strong>Account created</strong></li>
              <li><span className="questionnaire-dot" /><strong>Membership{planName ? ` (${planName})` : ""}</strong></li>
              <li className="is-current"><span className="questionnaire-dot" /><strong>Values questionnaire</strong><span className="questionnaire-step-description">{remaining ? `${remaining} questions to go.` : "Ready to review and save."}</span></li>
              <li><span className="questionnaire-dot" /><strong>Identity verification</strong><span className="questionnaire-step-description">Confirm your identity with your NIN.</span></li>
            </ol>
            <div className="questionnaire-info">
              <h3>Your next step</h3>
              <p>{remaining ? "Answer the remaining questions, then review and save your answers." : "Review and save your answers to continue."}</p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  )
}
