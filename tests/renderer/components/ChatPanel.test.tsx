/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, act } from '@testing-library/react';
import ChatPanel from '../../../src/renderer/components/ChatPanel';

// ── WebSocket mock ──────────────────────────────────────────────────────────
type WsHandler = ((event: { data: string }) => void) | null;

interface MockWsInstance {
  send: jest.Mock;
  close: jest.Mock;
  onopen: (() => void) | null;
  onmessage: WsHandler;
  readyState: number;
  triggerOpen: () => void;
  triggerMessage: (data: string) => void;
}

let lastWs: MockWsInstance | null = null;

function createMockWs(): MockWsInstance {
  const ws: MockWsInstance = {
    send: jest.fn(),
    close: jest.fn(),
    onopen: null,
    onmessage: null,
    readyState: 0,
    triggerOpen() {
      this.readyState = 1;
      if (this.onopen) this.onopen();
    },
    triggerMessage(data: string) {
      if (this.onmessage) this.onmessage({ data });
    },
  };
  return ws;
}

beforeEach(() => {
  lastWs = null;
  (global as any).WebSocket = jest.fn().mockImplementation((_url: string) => {
    lastWs = createMockWs();
    return lastWs;
  });
  // jsdom doesn't implement scrollIntoView
  window.HTMLElement.prototype.scrollIntoView = jest.fn();
});

afterEach(() => {
  jest.restoreAllMocks();
});

// ────────────────────────────────────────────────────────────────────────────

describe('ChatPanel', () => {
  it('shows "No stream selected" when mainChannel is null', () => {
    render(<ChatPanel mainChannel={null} />);
    expect(screen.getByText('No stream selected')).toBeInTheDocument();
  });

  it('does not create WebSocket when mainChannel is null', () => {
    render(<ChatPanel mainChannel={null} />);
    expect(global.WebSocket).not.toHaveBeenCalled();
  });

  it('shows channel name in header when mainChannel provided', () => {
    render(<ChatPanel mainChannel="xqc" />);
    expect(screen.getByText('#xqc')).toBeInTheDocument();
  });

  it('creates WebSocket when mainChannel is provided', () => {
    render(<ChatPanel mainChannel="xqc" />);
    expect(global.WebSocket).toHaveBeenCalledWith('wss://irc-ws.chat.twitch.tv:443');
  });

  it('sends JOIN and auth messages on open', () => {
    render(<ChatPanel mainChannel="xqc" />);
    act(() => { lastWs!.triggerOpen(); });
    expect(lastWs!.send).toHaveBeenCalledWith('CAP REQ :twitch.tv/tags twitch.tv/commands');
    expect(lastWs!.send).toHaveBeenCalledWith('PASS SCHMOOPIIE');
    expect(lastWs!.send).toHaveBeenCalledWith('NICK justinfan12345');
    expect(lastWs!.send).toHaveBeenCalledWith('JOIN #xqc');
  });

  it('joins channel in lowercase', () => {
    render(<ChatPanel mainChannel="XQC" />);
    act(() => { lastWs!.triggerOpen(); });
    expect(lastWs!.send).toHaveBeenCalledWith('JOIN #xqc');
  });

  it('displays PRIVMSG messages in the list', () => {
    render(<ChatPanel mainChannel="xqc" />);
    act(() => { lastWs!.triggerOpen(); });
    act(() => {
      lastWs!.triggerMessage(
        '@badge-info=;badges=;color=#FF0000;display-name=TestUser;id=abc :testuser!testuser@testuser.tmi.twitch.tv PRIVMSG #xqc :Hello world'
      );
    });
    expect(screen.getByText('TestUser')).toBeInTheDocument();
    expect(screen.getByText(': Hello world')).toBeInTheDocument();
  });

  it('falls back to "user" when display-name tag is missing', () => {
    render(<ChatPanel mainChannel="xqc" />);
    act(() => { lastWs!.triggerOpen(); });
    act(() => {
      lastWs!.triggerMessage(
        '@badge-info=;badges=;color=#FF0000 :testuser!testuser@testuser.tmi.twitch.tv PRIVMSG #xqc :No display name'
      );
    });
    expect(screen.getByText('user')).toBeInTheDocument();
  });

  it('uses default color #9ca3af when color tag is empty', () => {
    render(<ChatPanel mainChannel="xqc" />);
    act(() => { lastWs!.triggerOpen(); });
    act(() => {
      lastWs!.triggerMessage(
        '@display-name=NoColor;color= :nocolor!nocolor@nocolor.tmi.twitch.tv PRIVMSG #xqc :Hi'
      );
    });
    const userSpan = screen.getByText('NoColor');
    expect(userSpan.style.color).toBe('rgb(156, 163, 175)'); // #9ca3af in rgb
  });

  it('handles PING message and sends PONG', () => {
    render(<ChatPanel mainChannel="xqc" />);
    act(() => { lastWs!.triggerOpen(); });
    act(() => { lastWs!.triggerMessage('PING :tmi.twitch.tv'); });
    expect(lastWs!.send).toHaveBeenCalledWith('PONG :tmi.twitch.tv');
  });

  it('PING does not add to message list', () => {
    render(<ChatPanel mainChannel="xqc" />);
    act(() => { lastWs!.triggerOpen(); });
    act(() => { lastWs!.triggerMessage('PING :tmi.twitch.tv'); });
    // No messages should have been added
    expect(screen.queryByText(/PING/)).not.toBeInTheDocument();
  });

  it('ignores messages that do not match PRIVMSG pattern', () => {
    render(<ChatPanel mainChannel="xqc" />);
    act(() => { lastWs!.triggerOpen(); });
    act(() => { lastWs!.triggerMessage(':tmi.twitch.tv 001 justinfan12345 :Welcome'); });
    // No user message added
    expect(screen.queryByText(':1 :Welcome')).not.toBeInTheDocument();
  });

  it('closes WebSocket on unmount', () => {
    const { unmount } = render(<ChatPanel mainChannel="xqc" />);
    const ws = lastWs!;
    unmount();
    expect(ws.close).toHaveBeenCalled();
  });

  it('channel change: closes old WS and opens new one', () => {
    const { rerender } = render(<ChatPanel mainChannel="xqc" />);
    const firstWs = lastWs!;
    act(() => { firstWs.triggerOpen(); });

    rerender(<ChatPanel mainChannel="shroud" />);

    expect(firstWs.close).toHaveBeenCalled();
    expect(global.WebSocket).toHaveBeenCalledTimes(2);
    expect(lastWs).not.toBe(firstWs);
  });

  it('channel change to same channel does not re-create WS', () => {
    const { rerender } = render(<ChatPanel mainChannel="xqc" />);
    rerender(<ChatPanel mainChannel="xqc" />);
    expect(global.WebSocket).toHaveBeenCalledTimes(1);
  });

  it('channel change from null to a channel creates WS', () => {
    const { rerender } = render(<ChatPanel mainChannel={null} />);
    expect(global.WebSocket).not.toHaveBeenCalled();
    rerender(<ChatPanel mainChannel="xqc" />);
    expect(global.WebSocket).toHaveBeenCalledTimes(1);
  });

  it('messages are cleared on channel change', () => {
    const { rerender } = render(<ChatPanel mainChannel="xqc" />);
    act(() => { lastWs!.triggerOpen(); });
    act(() => {
      lastWs!.triggerMessage(
        '@display-name=SomeUser;color=#FF0000 :someuser!someuser@someuser.tmi.twitch.tv PRIVMSG #xqc :Old message'
      );
    });
    expect(screen.getByText('SomeUser')).toBeInTheDocument();

    rerender(<ChatPanel mainChannel="shroud" />);
    expect(screen.queryByText('SomeUser')).not.toBeInTheDocument();
  });

  it('accumulates multiple messages', () => {
    render(<ChatPanel mainChannel="xqc" />);
    act(() => { lastWs!.triggerOpen(); });
    act(() => {
      lastWs!.triggerMessage('@display-name=User1;color=#FF0000 :user1!user1@user1.tmi.twitch.tv PRIVMSG #xqc :Msg 1');
      lastWs!.triggerMessage('@display-name=User2;color=#00FF00 :user2!user2@user2.tmi.twitch.tv PRIVMSG #xqc :Msg 2');
    });
    expect(screen.getByText('User1')).toBeInTheDocument();
    expect(screen.getByText('User2')).toBeInTheDocument();
    expect(screen.getByText(': Msg 1')).toBeInTheDocument();
    expect(screen.getByText(': Msg 2')).toBeInTheDocument();
  });
});
