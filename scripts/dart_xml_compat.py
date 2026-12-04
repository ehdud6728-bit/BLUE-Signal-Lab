"""Conservative character-token normalization for non-conforming public DART XML."""
import re
from collections import Counter
from html.entities import name2codepoint

# Preserve comments, CDATA, PI and DOCTYPE as-is. Quoted attribute text and
# ordinary text may contain bare '&'; strict parsing still enforces markup.
TOKEN = re.compile(r'<!--.*?-->|<!\[CDATA\[.*?\]\]>|<\?.*?\?>|<!DOCTYPE[^>]*>|&(?:[A-Za-z_:][A-Za-z0-9_.:-]*;|#[^\s<>&;]*;)?|[\x0b\x0c]',re.S)

def normalize_xml_tokens(text):
    if re.search(r'<!DOCTYPE[^>]*\[|<!ENTITY\b',text,re.I|re.S):
        return text, {}
    counts=Counter()
    def replace(m):
        token=m.group()
        if token=='&':
            # Never mask a malformed numeric reference or an unterminated
            # known named character reference.
            following=text[m.end():m.end()+40]
            if following.startswith('#'):return token
            name=re.match(r'[A-Za-z][A-Za-z0-9]*',following)
            if name and name.group() in (set(name2codepoint)|{'apos'}):return token
            counts['literal_ampersand']+=1;return '&amp;'
        if token.startswith('&') and token.endswith(';'):
            name=token[1:-1]
            if name in name2codepoint and name not in {'amp','lt','gt','quot','apos'}:
                counts['html_reference:'+name]+=1;return '&#'+str(name2codepoint[name])+';'
        # These two non-XML whitespace characters are already collapsed by
        # the business-text whitespace normalization. Keep a count.
        if token in ('\x0b','\x0c'):
            counts['whitespace_U+%04X'%ord(token)]+=1;return ' '
        return token
    return TOKEN.sub(replace,text),dict(sorted(counts.items()))

def error_profile(text,line,column):
    import unicodedata
    lines=text.replace('\r\n','\n').replace('\r','\n').split('\n')
    row=lines[line-1] if 1<=line<=len(lines) else ''
    ch=row[column:column+1]
    around=row[max(0,column-20):column+21]
    return {'category':unicodedata.category(ch) if ch else 'END_OR_UNKNOWN',
            'syntax_char':ch if ch in '&<>;=\"\'' else None,
            'near_ampersand':'&' in around,
            'near_illegal_control':any(ord(c)<32 and c not in '\t\r\n' for c in around),
            'xml_illegal_controls':dict(sorted(Counter('U+%04X'%ord(c) for c in text if ord(c)<32 and c not in '\t\r\n').items()))}
