import { useState } from "react";
import {
  Check,
  Sparkles,
  Zap,
  KeyRound,
  Infinity as InfinityIcon,
  FlaskConical,
} from "lucide-react";
import { Dialog } from "./Dialog";
import { OrbitMark } from "./Brand";

export function Pricing({
  pro,
  onClose,
  onPro,
  onFree,
  onTopUp,
  onBYOK,
}: {
  pro: boolean;
  onClose: () => void;
  onPro: () => Promise<void>;
  onFree: () => Promise<void>;
  onTopUp: () => Promise<void>;
  onBYOK: () => void;
}) {
  const [pending, setPending] = useState(false);
  const apply = async (action: () => Promise<void>) => {
    setPending(true);
    try { await action(); } finally { setPending(false); }
  };
  return (
    <Dialog
      title="A little more possibility."
      subtitle="Make room for your biggest ideas."
      onClose={onClose}
      wide
    >
      <div className="pricing-content">
        <div className="test-checkout">
          <FlaskConical size={14} /> Demo checkout · No payment details. No real
          charges.
        </div>
        <div className="pricing-grid">
          <div className="price-card">
            <div className="plan-icon">
              <OrbitMark />
            </div>
            <h3>Orbit Free</h3>
            <p className="plan-tagline">For everyday curiosity.</p>
            <div className="price">
              $0<span>/ forever</span>
            </div>
            <ul>
              {[
                "10 daily credits",
                "1 credit per Flash-Lite demo message",
                "3 credits per Flash demo message",
                "Midnight & Light themes",
                "Live Wikipedia sources",
                "Subtle sponsor placeholder",
              ].map((t) => (
                <li key={t}>
                  <Check size={15} />
                  {t}
                </li>
              ))}
            </ul>
            <button
              className="secondary-button full-width"
              disabled={pending}
              onClick={pro ? () => void apply(onFree) : onClose}
            >
              {pro ? "Switch to Free" : "Your current plan"}
            </button>
          </div>
          <div className="price-card featured">
            <span className="recommended">
              <Sparkles size={13} /> ROOM TO GROW
            </span>
            <div className="plan-icon">
              <Sparkles size={22} />
            </div>
            <h3>Orbit Pro</h3>
            <p className="plan-tagline">Follow every “what if.”</p>
            <div className="price">
              $9.99<span>/ month</span>
            </div>
            <ul>
              {[
                "Unlimited messages",
                "Flash-Lite and Flash models",
                "Voice input & spoken responses",
                "Every theme, every mood",
                "Your own custom themes",
                "A completely ad-free space",
              ].map((t) => (
                <li key={t}>
                  <Check size={15} />
                  {t}
                </li>
              ))}
            </ul>
            <button
              className="primary-button full-width"
              disabled={pending}
              onClick={pro ? onClose : () => void apply(onPro)}
            >
              <InfinityIcon size={17} />
              {pro ? "You’re on Pro" : "Try Pro instantly"}
            </button>
          </div>
        </div>
        <div className="pricing-extras">
          <div>
            <span className="extra-icon">
              <Zap size={19} />
            </span>
            <div>
              <strong>A little extra fuel</strong>
              <p>100 extra credits · $2.99</p>
            </div>
            <button className="secondary-button" disabled={pending} onClick={() => void apply(onTopUp)}>
              Add credits
            </button>
          </div>
          <div>
            <span className="extra-icon">
              <KeyRound size={19} />
            </span>
            <div>
              <strong>Your key. Your Orbit.</strong>
              <p>BYOK developer access · Free</p>
            </div>
            <button className="secondary-button" onClick={onBYOK}>
              Connect key
            </button>
          </div>
        </div>
        <p className="pricing-disclaimer">
          All purchases are simulated. Use your own Gemini or OpenAI API key for live AI.
        </p>
      </div>
    </Dialog>
  );
}
