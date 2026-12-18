import Anthropic from '@anthropic-ai/sdk';
import { chromium } from 'playwright';

import { AccountTools } from './agent/account-tools.js';
import { FormTools } from './agent/form-tools.js';
import { SaveTool } from './agent/save-tool.js';
import { SessionStore } from './agent/session-store.js';
import { ToolDispatcher } from './agent/tool-dispatcher.js';
import { PlaywrightPageDriver } from './browser/playwright-page-driver.js';
import { Screencast } from './browser/screencast.js';
import { SerialQueue } from './common/serial-queue.js';
import { toolDefinitions } from './agent/tool-specs.js';
import type { AgentConfig, AppConfig } from './config.js';
import { toAnthropicTools } from './conversation/anthropic-tools.js';
import { Conversation, type ConversationListener } from './conversation/conversation.js';
import { AnthropicModelClient } from './conversation/model-client.js';
import { buildSystemPrompt } from './conversation/system-prompt.js';
import { AccountPage } from './espo/account-page.js';
import { AccountSearch } from './espo/account-search.js';
import { CalendarView } from './espo/calendar-view.js';
import { CallRecords } from './espo/call-records.js';
import { DemoLogin } from './espo/demo-login.js';
import { ScheduleCallForm } from './espo/schedule-call-form.js';
import type { Narrator } from './flows/narrator.js';
import { ScheduleCallRun } from './flows/schedule-call-run.js';

export interface AgentSession {
  readonly session: SessionStore;
  readonly tools: ToolDispatcher;
}

export interface App {
  readonly scheduleCall: ScheduleCallRun;
  /** A fresh conversation's state and tools, sharing the one browser page. */
  readonly agent: AgentSession;
  /** A live JPEG stream of the page, for the viewer. */
  readonly screencast: Screencast;
  close(): Promise<void>;
}

/** The composition root: one browser, one page, one driver shared by every CRM component. */
export async function compose(config: AppConfig, narrator: Narrator): Promise<App> {
  const browser = await chromium.launch({ headless: config.headless });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(config.timeoutMs);
  const driver = new PlaywrightPageDriver(page, {
    baseUrl: config.baseUrl,
    timeoutMs: config.timeoutMs,
    typingDelayMs: config.typingDelayMs,
  });
  try {
    await new DemoLogin(driver).ensure();
  } catch (e) {
    await browser.close();
    throw e;
  }
  const finder = new AccountSearch(driver);
  const opener = new AccountPage(driver);
  const form = new ScheduleCallForm(driver);
  const records = new CallRecords(driver);
  const calendar = new CalendarView(driver);
  const session = new SessionStore();
  const screencast = new Screencast(await page.context().newCDPSession(page));
  return {
    screencast,
    scheduleCall: new ScheduleCallRun(finder, opener, form, records, calendar, narrator),
    agent: {
      session,
      tools: new ToolDispatcher(
        new SerialQueue(),
        new AccountTools(session, finder, opener),
        new FormTools(session, form, () => new Date()),
        new SaveTool(session, form, records, calendar),
      ),
    },
    close: () => browser.close(),
  };
}

/** Claude driving the agent's tools. The Anthropic client reads its key from the environment. */
export function composeConversation(
  agent: AgentSession,
  config: AgentConfig,
  listener: ConversationListener,
  startedAt: Date,
): Conversation {
  return new Conversation(
    new AnthropicModelClient(new Anthropic()),
    agent.tools,
    agent.session,
    listener,
    {
      model: config.model,
      systemPrompt: buildSystemPrompt(startedAt),
      tools: toAnthropicTools(toolDefinitions()),
      maxSteps: config.maxSteps,
    },
  );
}
