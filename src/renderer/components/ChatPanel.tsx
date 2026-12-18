import React, { useEffect, useRef, useState } from 'react';
import { CHAT_PANEL_WIDTH } from '../../shared/types';

interface ChatMessage { user: string; text: string; color: string; }

interface Props { mainChannel: string | null; }

export default function ChatPanel({ mainChannel }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mainChannel) return;
    setMessages([]);
    const ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
      ws.send('PASS SCHMOOPIIE');
      ws.send('NICK justinfan12345');
      ws.send(`JOIN #${mainChannel.toLowerCase()}`);
    };

    ws.onmessage = (event) => {
      const raw: string = event.data;
      if (raw.startsWith('PING')) { ws.send('PONG :tmi.twitch.tv'); return; }

      const privmsgMatch = raw.match(/^@([^ ]+) :[^!]+!.+? PRIVMSG #[^ ]+ :(.+)$/);
      if (!privmsgMatch) return;

      const tags: Record<string, string> = {};
      privmsgMatch[1].split(';').forEach(tag => {
        const [k, v] = tag.split('=');
        tags[k] = v;
      });

      setMessages(prev => [
        ...prev.slice(-199),
        { user: tags['display-name'] ?? 'user', text: privmsgMatch[2], color: tags['color'] || '#9ca3af' },
      ]);
    };

    return () => { ws.close(); wsRef.current = null; };
  }, [mainChannel]);

  useEffect(() => {
    /* istanbul ignore next */
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  return (
    <div style={{ ...styles.panel, width: CHAT_PANEL_WIDTH }}>
      <div style={styles.header}>
        {mainChannel ? `#${mainChannel}` : 'No stream selected'}
      </div>
      <div style={styles.messages}>
        {messages.map((m, i) => (
          <div key={i} style={styles.msg}>
            <span style={{ color: m.color, fontWeight: 600 }}>{m.user}</span>
            <span style={styles.text}>: {m.text}</span>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  panel: {
    position: 'absolute', right: 0, top: 40, bottom: 0,
    background: '#0d1117', borderLeft: '1px solid #1f2937',
    display: 'flex', flexDirection: 'column', zIndex: 50,
  },
  header: {
    padding: '8px 12px', borderBottom: '1px solid #1f2937',
    color: '#9ca3af', fontSize: 13, fontFamily: 'system-ui',
  },
  messages: { flex: 1, overflowY: 'auto', padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 4 },
  msg: { fontSize: 13, fontFamily: 'system-ui', color: '#d1d5db', lineHeight: 1.4, wordBreak: 'break-word' },
  text: { color: '#d1d5db' },
};
