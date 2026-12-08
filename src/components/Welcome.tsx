import {
  Compass,
  PenLine,
  Lightbulb,
  CalendarDays,
  Sparkles,
} from "lucide-react";
import { OrbitMark } from "./Brand";

const cards = [
  {
    icon: Compass,
    color: "lilac",
    label: "Explore the world",
    text: "Big questions. Clear answers.",
    prompt: "What is quantum computing in simple terms?",
    example: "How does quantum computing work?",
  },
  {
    icon: PenLine,
    color: "peach",
    label: "Create something",
    text: "Turn a blank page into a beginning.",
    prompt: "Help me brainstorm a creative short story",
    example: "Help me brainstorm a story",
  },
  {
    icon: Lightbulb,
    color: "blue",
    label: "Learn a little more",
    text: "Make the complex click.",
    prompt: "Explain artificial intelligence for beginners",
    example: "Explain artificial intelligence",
  },
  {
    icon: CalendarDays,
    color: "green",
    label: "Find your focus",
    text: "A thoughtful plan for your day.",
    prompt: "Help me plan my day",
    example: "Help me plan my day",
  },
];
export function Welcome({
  onPrompt,
  demo,
}: {
  onPrompt: (p: string) => void;
  demo: boolean;
}) {
  return (
    <div className="welcome animate-enter">
      <div className="hero-symbol">
        <div className="orbit-track" />
        <OrbitMark />
        <span className="orbit-star">
          <Sparkles size={13} />
        </span>
      </div>
      <div className="eyebrow">A SPACE FOR YOUR CURIOSITY</div>
      <h1>
        A little curiosity.
        <br />
        <span>Endless possibilities.</span>
      </h1>
      <p className="welcome-description">
        Your ideas, a little brighter. Ask, explore, create.
        <br className="desktop-break" /> I’m Orbit. Let’s figure it out
        together.
      </p>
      <div className="suggestion-grid">
        {cards.map(({ icon: Icon, ...card }) => (
          <button
            className={`suggestion-card ${card.color}`}
            key={card.label}
            onClick={() => onPrompt(card.prompt)}
          >
            <div className="card-top">
              <span className="card-icon">
                <Icon size={19} />
              </span>
              <span className="card-plus">+</span>
            </div>
            <h3>{card.label}</h3>
            <p>{card.text}</p>
            <div className="card-example">“{card.example}”</div>
          </button>
        ))}
      </div>
      <div className="welcome-note">
        <span className="availability-dot" />
        {demo
          ? "Ready to explore in Demo mode. No API key needed."
          : "Connected to Gemini. Ready when you are."}
      </div>
    </div>
  );
}
