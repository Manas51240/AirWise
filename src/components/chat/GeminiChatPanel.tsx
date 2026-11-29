import { useState, type FormEvent } from 'react';
import { Send, Sparkles, ShieldCheck } from 'lucide-react';
import { STARTER_CHAT_PROMPTS } from '../../data/airwiseData';
import { sendChatMessage } from '../../services/apiClient';
import type {
  AirQualityResponse,
  AqiScale,
  ChatTurn,
  SelectedLocation,
  UserProfile,
  WeatherResponse,
} from '../../types/airwise';

interface GeminiChatPanelProps {
  location: SelectedLocation;
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  profile: UserProfile | null;
  preferredScale: AqiScale;
  aiConfigured: boolean;
}

interface UiMessage extends ChatTurn {
  meta?: string;
}

export function GeminiChatPanel({
  location,
  airQuality,
  weather,
  profile,
  preferredScale,
  aiConfigured,
}: GeminiChatPanelProps) {
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submitQuestion = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const nextHistory: ChatTurn[] = messages.map(({ role, content }) => ({ role, content }));
    setMessages((prev) => [...prev, { role: 'user', content: trimmed }]);
    setInput('');
    setLoading(true);
    setError('');

    try {
      const response = await sendChatMessage({
        message: trimmed,
        history: nextHistory,
        location,
        profile,
        preferredScale,
        airQuality,
        weather,
      });

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: response.reply,
          meta: `${response.provider === 'gemini' ? `Gemini (${response.model})` : response.provider} · Scenario: ${response.scenario}`,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitQuestion(input);
  };

  return (
    <section
      aria-label="Grounded AI air quality assistant"
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-teal-800">
            Rule-Grounded GenAI Assistant
          </p>
          <h2 className="mt-1 text-xl font-bold text-slate-900">
            Ask About Today&apos;s Smog, Routines, or Impact
          </h2>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700">
          <ShieldCheck className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
          <span>
            {aiConfigured ? 'Gemini Live + Locked Rules' : 'Deterministic Fallback Active'}
          </span>
        </span>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {STARTER_CHAT_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={loading}
            onClick={() => void submitQuestion(prompt)}
            className="rounded-full border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-teal-50 hover:border-teal-400 disabled:opacity-60"
          >
            {prompt}
          </button>
        ))}
      </div>

      <div
        className="mt-4 max-h-96 min-h-48 space-y-3 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-4"
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <div className="flex items-start gap-2.5 text-xs text-slate-600">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
            <p>
              Every reply runs through the deterministic safety engine for{' '}
              <strong>{location.name}</strong> first—never inventing AQI numbers or overriding
              respiratory thresholds.
            </p>
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div
              key={idx}
              className={`rounded-xl p-3 text-sm leading-relaxed ${
                msg.role === 'user'
                  ? 'ml-auto max-w-[85%] bg-teal-700 text-white'
                  : 'mr-auto max-w-[90%] border border-slate-200 bg-white text-slate-900'
              }`}
            >
              <p className="whitespace-pre-line">{msg.content}</p>
              {msg.meta && (
                <p className="mt-1.5 text-[11px] font-medium text-slate-500">{msg.meta}</p>
              )}
            </div>
          ))
        )}
        {loading && (
          <p className="text-xs font-medium text-slate-600" role="status">
            Evaluating locked rules and drafting grounded response...
          </p>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-2 text-xs text-rose-700">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-3 flex gap-2">
        <label htmlFor="chat-input" className="sr-only">
          Ask an air quality question
        </label>
        <input
          id="chat-input"
          type="text"
          maxLength={500}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about window timing, DIY filters, commutes, or community actions..."
          className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          <span>Send</span>
        </button>
      </form>
    </section>
  );
}
