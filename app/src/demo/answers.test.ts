import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Link } from './openrouter';
import { Answers } from './WhoAnswers';

const shown = (now: Link) => renderToStaticMarkup(createElement(Answers, { now }));

vi.mock('../lib/router', () => ({})); // it reads the address bar

describe('who answers in the preview', () => {
  it('explains how to connect OpenRouter, with what to paste', () => {
    expect(shown('none')).toContain('Claude, for now.');
    expect([...shown('none').matchAll(/<code>(.*?)<\/code>/g)].map((m) => m[1])).toEqual(['https://claude.ai/customize/connectors', 'OpenRouter', 'https://mcp.openrouter.ai/mcp']);
  });

  it('says whose credit it is once it is connected', () => {
    expect(shown('ready')).toContain('your OpenRouter credit');
    expect(shown('ready')).not.toContain('<details');
  });

  it('says so when it is time to sign in again', () => {
    expect(shown('lapsed')).toContain('sign in again');
  });
});
