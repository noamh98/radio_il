#!/usr/bin/env python3
"""Stop hook: blocks a final reply to the owner that is not mostly Hebrew.

Counts Hebrew and Latin letters in the last assistant text, after removing
code blocks, inline code, URLs and file paths. When Latin letters clearly
outnumber Hebrew ones, the stop is blocked once and Claude rewrites in Hebrew.
"""
import json
import re
import sys

MIN_LETTERS = 40      # very short replies are not judged
MAX_LATIN_SHARE = 0.5  # more Latin than this share of letters: not Hebrew


def last_assistant_text(transcript_path):
    text = ''
    with open(transcript_path, encoding='utf-8') as f:
        for line in f:
            try:
                entry = json.loads(line)
            except ValueError:
                continue
            if entry.get('type') == 'user' and not entry.get('isMeta'):
                message = entry.get('message', {})
                content = message.get('content')
                # A real user turn (not a tool result) starts a new reply.
                if isinstance(content, str) or (
                    isinstance(content, list) and any(c.get('type') == 'text' for c in content if isinstance(c, dict))
                ):
                    text = ''
            if entry.get('type') != 'assistant':
                continue
            for part in entry.get('message', {}).get('content', []) or []:
                if isinstance(part, dict) and part.get('type') == 'text':
                    text += '\n' + part.get('text', '')
    return text


def strip_non_prose(text):
    text = re.sub(r'```.*?```', ' ', text, flags=re.S)
    text = re.sub(r'`[^`]*`', ' ', text)
    text = re.sub(r'https?://\S+', ' ', text)
    text = re.sub(r'\S*[/\\]\S*', ' ', text)  # paths
    return text


def verdict(text):
    prose = strip_non_prose(text)
    hebrew = len(re.findall(r'[\u0590-\u05FF]', prose))
    latin = len(re.findall(r'[A-Za-z]', prose))
    total = hebrew + latin
    if total < MIN_LETTERS:
        return True
    return latin / total <= MAX_LATIN_SHARE


def main():
    payload = json.load(sys.stdin)
    if payload.get('stop_hook_active'):
        return  # already sent back once: never loop
    path = payload.get('transcript_path')
    if not path:
        return
    try:
        text = last_assistant_text(path)
    except OSError:
        return
    if not verdict(text):
        print(json.dumps({
            'decision': 'block',
            'reason': 'התשובה האחרונה לא בעברית. כתוב אותה מחדש בעברית בלבד, לפי ASD-STE100. '
                      'The last reply is not in Hebrew: rewrite it in Hebrew only.',
        }, ensure_ascii=False))


if __name__ == '__main__':
    main()
