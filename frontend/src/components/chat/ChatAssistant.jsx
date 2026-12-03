import { useEffect, useRef, useState } from 'react';
import { MessageCircleHeart, Send, X, Sparkles, FileSearch } from 'lucide-react';
import { chatApi } from '../../api/lumenApi';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { LogoMark } from '../common/BrandLogo';
import { Spinner } from '../common/Feedback';
import { shortName } from '../../utils/formatters';

const SUGGESTIONS = {
  default: ['How do I upload a scan?', 'What does the heat map show?', 'How is disease progression calculated?', 'What is a confidence score?'],
  analysis: ['Explain this result in simple words', 'What does the severity score mean?', 'What should be the next steps?', 'Explain each finding'],
};

/** Renders light markdown (bold, bullet lists, line breaks) safely without HTML injection. */
function MessageText({ text }) {
  return text.split('\n').map((line, index) => {
    const bullet = /^\s*[-*•]\s+/.test(line);
    const content = line.replace(/^\s*[-*•]\s+/, '');
    const parts = content.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : <span key={i}>{part.replace(/^#+\s*/, '')}</span>
    );
    if (!line.trim()) return <div key={index} className="chat-gap" />;
    return bullet ? (
      <div key={index} className="chat-bullet">
        • {parts}
      </div>
    ) : (
      <p key={index}>{parts}</p>
    );
  });
}

export default function ChatAssistant() {
  const { user } = useAuth();
  const { open, setOpen, activeAnalysis, pendingQuestion, setPendingQuestion } = useChat();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, sending, open]);

  const send = async (text) => {
    const question = text.trim();
    if (!question || sending) return;
    const history = messages.map(({ role, content }) => ({ role, content }));
    setMessages((prev) => [...prev, { role: 'user', content: question }]);
    setInput('');
    setSending(true);
    try {
      const { reply } = await chatApi.send(question, history, activeAnalysis?.id);
      setMessages((prev) => [...prev, { role: 'assistant', content: reply }]);
    } catch (error) {
      setMessages((prev) => [...prev, { role: 'assistant', content: `Sorry, I could not answer right now. ${error.message}`, error: true }]);
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (pendingQuestion && open) {
      send(pendingQuestion);
      setPendingQuestion(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingQuestion, open]);

  const suggestions = activeAnalysis ? SUGGESTIONS.analysis : SUGGESTIONS.default;

  return (
    <>
      <button type="button" className={`chat-fab ${open ? 'hidden' : ''}`} onClick={() => setOpen(true)} aria-label="Open Lumi assistant">
        <MessageCircleHeart size={26} />
        <span>Ask Lumi</span>
      </button>

      {open && (
        <section className="chat-panel" aria-label="Lumi assistant">
          <header className="chat-header">
            <LogoMark size={34} />
            <div>
              <strong>Lumi · AI Assistant</strong>
              <small>Ask about the app, reports or abnormalities</small>
            </div>
            <button type="button" className="icon-button light" onClick={() => setOpen(false)} aria-label="Close assistant">
              <X size={20} />
            </button>
          </header>

          {activeAnalysis && (
            <div className="chat-context">
              <FileSearch size={15} /> Discussing: {activeAnalysis.label}
            </div>
          )}

          <div className="chat-messages" ref={listRef}>
            {messages.length === 0 && (
              <div className="chat-welcome">
                <Sparkles size={22} />
                <p>
                  Hi {shortName(user.fullName)}! I'm <strong>Lumi</strong>. I can explain LumenDx features, every parameter in your analysis or report, and medical terms.
                </p>
              </div>
            )}
            {messages.map((message, index) => (
              <div key={index} className={`chat-bubble ${message.role} ${message.error ? 'error' : ''}`}>
                <MessageText text={message.content} />
              </div>
            ))}
            {sending && (
              <div className="chat-bubble assistant typing">
                <Spinner size={14} /> Lumi is thinking…
              </div>
            )}
          </div>

          {messages.length < 2 && (
            <div className="chat-suggestions">
              {suggestions.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} disabled={sending}>
                  {s}
                </button>
              ))}
            </div>
          )}

          <form
            className="chat-input"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type your question…" maxLength={2000} />
            <button type="submit" className="btn btn-primary btn-icon" disabled={!input.trim() || sending} aria-label="Send">
              <Send size={18} />
            </button>
          </form>
          <p className="chat-disclaimer">Lumi provides information, not a medical diagnosis.</p>
        </section>
      )}
    </>
  );
}
