#!/usr/bin/env python3
"""
Fix SQL syntax errors - replace single $ with $$ in function definitions
"""

import os
import re
import glob

def fix_sql_file(filepath):
    """Fix SQL syntax in a single file"""
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            content = f.read()
        
        original_content = content
        
        # Replace single $ with $$ in function definitions
        # Pattern 1: AS $\n
        content = re.sub(r'AS \$\n', r'AS $$\n', content)
        
        # Pattern 2: ) AS $\n
        content = re.sub(r'\) AS \$\n', r') AS $$\n', content)
        
        # Pattern 3: \n$ LANGUAGE
        content = re.sub(r'\n\$ LANGUAGE', r'\n$$ LANGUAGE', content)
        
        # Pattern 4: \n$\n (standalone $)
        content = re.sub(r'\n\$\n', r'\n$$\n', content)
        
        if content != original_content:
            with open(filepath, 'w', encoding='utf-8') as f:
                f.write(content)
            print(f"✅ Fixed: {filepath}")
            return True
        else:
            print(f"⏭️  Skipped (no changes): {filepath}")
            return False
            
    except Exception as e:
        print(f"❌ Error fixing {filepath}: {str(e)}")
        return False

def main():
    """Main function to fix all SQL files"""
    print("🔧 Fixing SQL syntax errors...\n")
    
    # Find all SQL files
    sql_files = []
    sql_files.extend(glob.glob('sql/**/*.sql', recursive=True))
    sql_files.extend(glob.glob('database/**/*.sql', recursive=True))
    
    # Remove duplicates
    sql_files = list(set(sql_files))
    
    print(f"Found {len(sql_files)} SQL files\n")
    
    fixed_count = 0
    for filepath in sorted(sql_files):
        if fix_sql_file(filepath):
            fixed_count += 1
    
    print(f"\n{'='*50}")
    print(f"✅ Fixed {fixed_count} files")
    print(f"{'='*50}")

if __name__ == "__main__":
    main()
