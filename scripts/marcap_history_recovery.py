"""Verified recovery of the unavailable FinanceData/marcap history.

The fallback is not an alternative market data provider. The pinned Git tree
contains the exact previously recorded blob IDs. Verify downloaded bytes
before parquet parsing. No stale replacement for current KRX EOD.
"""
import hashlib

PIN='97bca96b7712c980e143780cd4aa4a7e581fad92'
ARCHIVE_URL='https://raw.githubusercontent.com/hanjae9677-hub/marcap/'+PIN+'/data/marcap-{}.parquet'
# Git blob identities and file lengths checked via the pinned tree on 2026-12-10 KST.
ARCHIVE={
    2024:(24572111,'b69c5222d015c81f19f90f581faabe4dd1a919b4','b0c38943e67637d5faf88429880092cf0f46a394be39860dd3bcd0b04231bccb'),
    2025:(25153419,'e817f0729b787fe03904982a37b1d84d26d70206','2bfd93c217eb74263bc5020b23fa6debb6b02531c11eaccc2826639bc191559e'),
    2026:(23803807,'88b01936efb0e53c32da7a52b930d0907e5be336','00c161953c815bab74974f07e040150c20dfc8b93201d83cd912358f5744845d'),
}

def read_year(year, primary_url, session):
    response=session.get(primary_url.format(year),timeout=90)
    if response.status_code not in (404,410) or year not in ARCHIVE:
        response.raise_for_status()
        return response.content
    return read_pinned_year(year, session)

def read_pinned_year(year, session):
    """Read the immutable archive directly for frozen research, never live history."""
    if year not in ARCHIVE:
        raise ValueError('MARCAP_PINNED_YEAR_NOT_AVAILABLE:'+str(year))
    response=session.get(ARCHIVE_URL.format(year),timeout=90)
    response.raise_for_status()
    blob=response.content
    size,git_sha,sha256=ARCHIVE[year]
    got_git=hashlib.sha1(('blob '+str(len(blob))+'\0').encode('ascii')+blob).hexdigest()
    got_sha=hashlib.sha256(blob).hexdigest()
    if len(blob)!=size or got_git!=git_sha or got_sha!=sha256:
        raise ValueError('MARCAP_PINNED_RECOVERY_HASH_MISMATCH:'+str(year))
    print('BLUE_MARCAP_PINNED_RECOVERY',year,'commit='+PIN,'git_blob='+got_git,'sha256='+got_sha,flush=True)
    return blob
