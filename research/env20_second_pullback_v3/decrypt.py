import argparse,base64,hashlib,json
from pathlib import Path
from cryptography.hazmat.primitives import hashes,serialization
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
p=argparse.ArgumentParser();p.add_argument('sealed',type=Path);p.add_argument('key',type=Path);p.add_argument('out',type=Path);a=p.parse_args()
z=json.loads(a.sealed.read_text());assert z['schema']=='BLUE_P2_V3_RSA_AES_GCM'
k=serialization.load_pem_private_key(a.key.read_bytes(),password=None);fingerprint=hashlib.sha256(k.public_key().public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)).hexdigest();assert fingerprint==z['fingerprint']
dec=base64.b64decode
key=k.decrypt(dec(z['key']),padding.OAEP(mgf=padding.MGF1(hashes.SHA256()),algorithm=hashes.SHA256(),label=None));plain=AESGCM(key).decrypt(dec(z['nonce']),dec(z['ciphertext']),(z['schema']+'|'+fingerprint).encode());a.out.write_bytes(plain)
print('Decrypted authenticated evidence; keys and raw case rows remain private.')
