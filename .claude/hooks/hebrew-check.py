#!/usr/bin/env python3
"""Stop hook: blocks a final reply to the owner that is not mostly Hebrew.

Judges only the LAST assistant text message of the turn (as the clinic repo's
hebrew-reply-guard does): earlier interim notes are not counted twice. Code
blocks, inline code, URLs and paths are removed before counting letters.
Loop guard: when stop_hook_active is true (already sent back once), allow.
Self-test: python3 hebrew-check.py --self-test
"""
import json
import re
import sys

MIN_LETTERS = 40       # very short replies are not judged
MAX_LATIN_SHARE = 0.5  # more Latin than this share of letters: not Hebrew
REASON = ('התשובה האחרונה לא בעברית. כתוב אותה מחדש בעברית בלבד, לפי ASD-STE100. '
          'The last reply is not in Hebrew: rewrite it in Hebrew only.')


def last_assistant_text(lines):
    """Walks back from the end: the newest assistant message that has text, before the last real user prompt."""
    for line in reversed(lines):
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        if entry.get('type') == 'user' and not entry.get('isMeta'):
            content = entry.get('message', {}).get('content')
            if isinstance(content, str):
                return ''  # reached the owner's prompt: no assistant text after it
        if entry.get('type') != 'assistant':
            continue
        parts = entry.get('message', {}).get('content') or []
        text = '\n'.join(p.get('text', '') for p in parts if isinstance(p, dict) and p.get('type') == 'text')
        if text.strip():
            return text
    return ''


def strip_non_prose(text):
    text = re.sub(r'```.*?```', ' ', text, flags=re.S)
    text = re.sub(r'`[^`]*`', ' ', text)
    text = re.sub(r'https?://\S+', ' ', text)
    return re.sub(r'\S*[/\\]\S*', ' ', text)


def is_hebrew(text):
    prose = strip_non_prose(text)
    hebrew = len(re.findall(r'[\u0590-\u05FF]', prose))
    latin = len(re.findall(r'[A-Za-z]', prose))
    if hebrew + latin < MIN_LETTERS:
        return True
    return latin / (hebrew + latin) <= MAX_LATIN_SHARE


def self_test():
    cases = [
        (True, 'השלב הושלם. כל הבדיקות עברו, והאתר עלה. הצעד הבא שלך: לפתוח את האתר בטלפון.'),
        (False, 'The phase is done and all tests passed. Your next step is to open the site on your phone.'),
        (True, 'הבדיקות עברו. `npm run verify` ו-`src/player/engine.ts` בסדר, והאתר https://noamh98.github.io/radio_il/ עלה.'),
        (True, 'ok'),
    ]
    ok = sum(1 for want, text in cases if is_hebrew(text) == want)
    interim = [json.dumps({'type': 'user', 'message': {'content': 'בקשה'}}),
               json.dumps({'type': 'assistant', 'message': {'content': [{'type': 'text', 'text': 'Interim English note that should not count at all here.'}]}}),
               json.dumps({'type': 'assistant', 'message': {'content': [{'type': 'text', 'text': 'התשובה הסופית בעברית, עם כמה משפטים קצרים וברורים לבעלים.'}]}})]
    ok += 1 if is_hebrew(last_assistant_text(interim)) else 0
    total = len(cases) + 1
    print(f'self-test: {ok}/{total} passed')
    return ok == total


def main():
    if len(sys.argv) > 1 and sys.argv[1] == '--self-test':
        sys.exit(0 if self_test() else 1)
    try:
        payload = json.load(sys.stdin)
    except ValueError:
        return
    if payload.get('stop_hook_active'):
        return
    path = payload.get('transcript_path')
    if not path:
        return
    try:
        with open(path, encoding='utf-8') as f:
            text = last_assistant_text(f.read().splitlines())
    except OSError:
        return
    if not is_hebrew(text):
        print(json.dumps({'decision': 'block', 'reason': REASON}, ensure_ascii=False))


if __name__ == '__main__':
    main()
