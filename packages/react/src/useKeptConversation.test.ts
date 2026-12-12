// The conversation a chat keeps under a `persist` name (useKeptConversation.ts), read from `useAiChat` on the stand-ins
// of React (chatHook.testing.ts): what a page takes back, keeps and forgets as the visitor's AI connects, disconnects
// or changes account.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AiConnect, ChatMessage, ConnectionState } from '@tensorpass/aiconnect';
import type { ChatTurn, UseAiChatOptions } from './useAiChat.ts';
import { bookSession, cells, connect, runCleanups, useAiChat } from './chatHook.testing.ts';

// A page's tab, whose sessionStorage a test reads and writes in the map it returns. The page never goes.
function openTab(t: { after: (cleanup: () => void) => void }): Map<string, string> {
  const values = new Map<string, string>();
  const sessionStorage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
  Object.assign(globalThis, { window: { sessionStorage, addEventListener() {}, removeEventListener() {} } });
  // The chat leaves the page before the tab goes, so its cleanups find the window they listened on.
  t.after(() => {
    runCleanups();
    Reflect.deleteProperty(globalThis, 'window');
  });
  return values;
}

// Starts a render of the hook from its first cell, as React does once its state changed.
function nextRender(): void {
  runCleanups();
  cells.cursor = 0;
  cells.effects = [];
}

// Renders the hook again and runs the effects of that render.
function useRenderedChat(options: UseAiChatOptions) {
  nextRender();
  const chat = useAiChat(options);
  for (const effect of cells.effects) {
    const cleanup = effect();
    if (typeof cleanup === 'function') {
      cells.cleanups.push(cleanup as () => void);
    }
  }
  return chat;
}

// Lets the settled state the effects wait for arrive.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

// The cells after the hook's own, the ref of whether the chat left the page included: the name the conversation is
// kept under, whether the page settled which AI
// answers it, the latest values of the hook, then whether the page took the conversation back.
const restoredCell = 11;
const turnsCell = 4;

const PIRANESI = 'https://books.example/piranesi';

// What an earlier page of the shop kept: one question, answered after a search that gave the book's address.
const keptShop = JSON.stringify({
  format: 1,
  account: null,
  open: true,
  turns: [{ question: 'Which book?', answer: `Try [Piranesi](${PIRANESI}).`, tools: [] }],
  transcript: [
    { role: 'user', content: 'Which book?' },
    { role: 'assistant', content: '', toolCalls: [{ id: 'c1', name: 'search_books', arguments: {} }] },
    { role: 'tool', toolCallId: 'c1', name: 'search_books', content: JSON.stringify({ url: PIRANESI }) },
    { role: 'assistant', content: `Try [Piranesi](${PIRANESI}).` },
  ],
});

test('a chat kept under a name takes its conversation back, under this page\'s instructions and links', async (t) => {
  const tab = openTab(t);
  tab.set('aiconnect:chat:shop', keptShop);
  const { session, requests } = bookSession('Circe, also a myth told again.');
  connect(session);
  const options = { system: 'You answer about the books of this page.', persist: 'shop' };
  useRenderedChat(options);
  await settle();
  const chat = useRenderedChat(options);
  await settle();
  assert.equal(cells.values[restoredCell], true);
  assert.deepEqual((cells.values[turnsCell] as ChatTurn[]).map(({ question }) => question), ['Which book?']);
  assert.equal(chat.linkAllowed(PIRANESI), true, 'the search the earlier page ran gave this address');
  await chat.send('And another one?');
  const [instructions, ...sent] = requests[0].messages;
  assert.match(String(instructions.content), /You answer about the books of this page\./);
  assert.deepEqual(sent.filter(({ role }) => role === 'user').map(({ content }) => content),
    ['Which book?', 'And another one?']);
});

test('a chat kept under a name keeps each exchange once its answer ends, and New chat forgets it', async (t) => {
  const tab = openTab(t);
  const { session } = bookSession('Try Piranesi.');
  connect(session);
  const options = { system: 'You answer about books.', persist: 'shop' };
  const chat = useRenderedChat(options);
  await settle();
  assert.equal(tab.size, 0, 'an empty conversation keeps nothing');
  await chat.send('Which book next?');
  useRenderedChat(options);
  await settle();
  const kept = JSON.parse(tab.get('aiconnect:chat:shop')!) as { turns: ChatTurn[]; transcript: ChatMessage[] };
  assert.deepEqual(kept.turns.map(({ question, answer: text }) => ({ question, text })), [
    { question: 'Which book next?', text: 'Try Piranesi.' },
  ]);
  assert.deepEqual(kept.transcript.map(({ content }) => content), ['Which book next?', 'Try Piranesi.']);
  chat.reset();
  useRenderedChat(options);
  await settle();
  assert.equal(tab.size, 0);
});

test('a page whose AI is not connected forgets the conversation an earlier page kept, and shows none', async (t) => {
  const tab = openTab(t);
  tab.set('aiconnect:chat:shop', keptShop);
  const { session } = bookSession();
  connect(session);
  const context = cells.context as { client: { state: ConnectionState }; state: ConnectionState };
  context.client.state = { status: 'noWallet' };
  Object.assign(context.client, { settledState: async () => ({ status: 'noWallet' }) });
  const options = { system: 'You answer about books.', persist: 'shop' };
  useRenderedChat(options);
  await settle();
  useRenderedChat(options);
  await settle();
  assert.equal(tab.size, 0);
  assert.deepEqual(cells.values[turnsCell], []);
  assert.equal(cells.values[restoredCell], false);
});

// A page whose wallet is locked as it loads, which answers `status` as it does for a site the visitor never approved:
// `disconnected`. The page connects to `link` once `tell` gives it the client's next state, as the link notice of the
// unlock does.
function lockedPage(link: Partial<ConnectionState & { status: 'connected' }> = {}) {
  const { session } = bookSession();
  connect(session, link);
  const { client } = cells.context as { client: AiConnect & { state: ConnectionState } };
  const unlocked = client.state;
  let follow: (state: ConnectionState) => void = () => undefined;
  client.state = { status: 'disconnected' };
  Object.assign(client, { settledState: async () => client.state, subscribe: (listener: typeof follow) => {
    follow = listener;
    return () => undefined;
  } });
  return { unlocked, tell: (state: ConnectionState) => follow(client.state = state) };
}

test('a page that loads while the wallet is locked keeps the conversation, takes it back at the unlock, and forgets '
  + 'it at a later disconnect', async (t) => {
  const tab = openTab(t);
  tab.set('aiconnect:chat:shop', keptShop);
  const { unlocked, tell } = lockedPage();
  const options = { system: 'You answer about books.', persist: 'shop' };
  useRenderedChat(options);
  await settle();
  assert.equal(tab.size, 1, 'the locked page keeps the conversation');
  tell(unlocked);
  useRenderedChat(options);
  await settle();
  assert.equal(cells.values[restoredCell], true);
  assert.deepEqual((cells.values[turnsCell] as ChatTurn[]).map(({ question }) => question), ['Which book?']);
  tell({ status: 'disconnected' });
  assert.equal(tab.size, 0, 'a disconnect during the visit forgets it');
});

test('a page that loads while the wallet is locked forgets the conversation once another account connects '
  + 'it', async (t) => {
  const tab = openTab(t);
  tab.set('aiconnect:chat:shop', keptShop);
  const { unlocked, tell } = lockedPage({ account: 'openrouter' });
  const options = { system: 'You answer about books.', persist: 'shop' };
  useRenderedChat(options);
  await settle();
  assert.equal(tab.size, 1);
  tell(unlocked);
  useRenderedChat(options);
  await settle();
  assert.equal(tab.size, 0);
  assert.deepEqual(cells.values[turnsCell], []);
  assert.equal(cells.values[restoredCell], false);
});

test('a chat without a name keeps nothing in the tab', async (t) => {
  const tab = openTab(t);
  const { session } = bookSession('Try Piranesi.');
  connect(session);
  const chat = useRenderedChat({ system: 'You answer about books.' });
  await settle();
  await chat.send('Which book next?');
  useRenderedChat({ system: 'You answer about books.' });
  await settle();
  assert.equal(tab.size, 0);
});

test('a chat keeps its conversation under the name it started with, and reports a later one', async (t) => {
  const tab = openTab(t);
  const errors = t.mock.method(console, 'error', () => undefined);
  const { session } = bookSession('Try Piranesi.');
  connect(session);
  const chat = useRenderedChat({ system: 'You answer about books.', persist: 'shop' });
  await settle();
  await chat.send('Which book next?');
  useRenderedChat({ system: 'You answer about books.', persist: 'help' });
  await settle();
  assert.deepEqual([...tab.keys()], ['aiconnect:chat:shop']);
  assert.ok(errors.mock.calls.some(({ arguments: [text] }) => /"shop", not "help"/.test(String(text))));
});

test('a conversation another account answered is forgotten in place of reaching this page\'s account', async (t) => {
  const tab = openTab(t);
  tab.set('aiconnect:chat:shop', keptShop);
  const { session, requests } = bookSession('Circe.');
  connect(session, { account: 'openrouter' });
  const options = { system: 'You answer about books.', persist: 'shop' };
  useRenderedChat(options);
  await settle();
  const chat = useRenderedChat(options);
  await settle();
  assert.equal(tab.size, 0);
  assert.deepEqual(cells.values[turnsCell], []);
  assert.equal(cells.values[restoredCell], false);
  await chat.send('A book?');
  assert.deepEqual(requests[0].messages.filter(({ role }) => role === 'user').map(({ content }) => content),
    ['A book?']);
  useRenderedChat(options);
  await settle();
  assert.equal((JSON.parse(tab.get('aiconnect:chat:shop')!) as { account: string }).account, 'openrouter');
});

test('a site that forgets the conversation at its own sign out starts the chat over and keeps nothing', async (t) => {
  const tab = openTab(t);
  const { forgetConversation } = await import('./savedConversation.ts');
  const { session } = bookSession('Try Piranesi.');
  connect(session);
  const options = { system: 'You answer about books.', persist: 'shop' };
  const chat = useRenderedChat(options);
  await settle();
  await chat.send('Which book next?');
  useRenderedChat(options);
  await settle();
  assert.equal(tab.size, 1);
  forgetConversation('shop');
  useRenderedChat(options);
  await settle();
  assert.equal(tab.size, 0);
  assert.deepEqual(cells.values[turnsCell], []);
  assert.deepEqual((cells.values[0] as { current: ChatMessage[] }).current.map(({ role }) => role), ['system']);
});
