#!/usr/bin/env python3
import re

files = [
    'sql/functions/005_referral_functions.sql',
    'database/functions/005_referral_functions.sql'
]

for filepath in files:
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            content = f.read()
        
        # Replace the corrupted text
        content = re.sub(r'test_database_connection\.py', '$$', content)
        
        with open(filepath, 'w', encoding='utf-8') as f:
            f.write(content)
        
        print(f"✅ Fixed: {filepath}")
    except Exception as e:
        print(f"❌ Error: {filepath} - {e}")
