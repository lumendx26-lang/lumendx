import { createContext, useContext, useMemo, useState } from 'react';

// Lets pages tell the chatbot which analysis the user is currently viewing.
const ChatContext = createContext(null);

export function ChatProvider({ children }) {
  const [activeAnalysis, setActiveAnalysis] = useState(null); // { id, label }
  const [open, setOpen] = useState(false);
  const [pendingQuestion, setPendingQuestion] = useState(null);

  const value = useMemo(
    () => ({
      activeAnalysis,
      setActiveAnalysis,
      open,
      setOpen,
      pendingQuestion,
      setPendingQuestion,
      ask: (question) => {
        setPendingQuestion(question);
        setOpen(true);
      },
    }),
    [activeAnalysis, open, pendingQuestion]
  );
  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export const useChat = () => useContext(ChatContext);
