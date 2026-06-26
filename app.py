import os
import re
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request
import requests
from bs4 import BeautifulSoup

app = Flask(__name__)

# Cache for parsed release notes
CACHE = {
    "data": None,
    "etag": None,
    "last_modified": None
}

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def fetch_and_parse_feed(force_refresh=False):
    global CACHE
    
    if not force_refresh and CACHE["data"] is not None:
        return CACHE["data"], None

    try:
        headers = {}
        # Simple cache validation (optional but nice)
        # if CACHE["etag"] and not force_refresh:
        #     headers["If-None-Match"] = CACHE["etag"]
        
        response = requests.get(FEED_URL, headers=headers, timeout=15)
        response.raise_for_status()
        
        # If we got a 304 Not Modified, we could return cached data, but
        # standard feeds might not support it fully, so we fetch live.
        
        # Parse XML
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        root = ET.fromstring(response.content)
        
        updates = []
        
        for entry in root.findall('atom:entry', ns):
            date_str = entry.find('atom:title', ns).text
            # Use updated timestamp if needed
            updated_elem = entry.find('atom:updated', ns)
            updated_str = updated_elem.text if updated_elem is not None else ""
            
            # Try to get alternate link
            link_elem = entry.find("atom:link[@rel='alternate']", ns)
            if link_elem is None:
                link_elem = entry.find("atom:link", ns)
            
            link = link_elem.attrib.get('href') if link_elem is not None else "https://cloud.google.com/bigquery/docs/release-notes"
            
            content_elem = entry.find('atom:content', ns)
            if content_elem is None or not content_elem.text:
                continue
                
            content_html = content_elem.text
            soup = BeautifulSoup(content_html, 'html.parser')
            
            h3s = soup.find_all('h3')
            
            if not h3s:
                # If there are no h3 tags, we treat the entire entry content as one general update
                text_content = soup.get_text().strip()
                updates.append({
                    "id": f"{re.sub(r'[^a-zA-Z0-9]', '_', date_str)}_general",
                    "date": date_str,
                    "updated": updated_str,
                    "type": "General",
                    "content_html": str(soup),
                    "content_text": text_content,
                    "link": link
                })
                continue
                
            for idx, h3 in enumerate(h3s):
                update_type = h3.get_text().strip()
                
                # Gather siblings until the next h3
                sibling_html = []
                sibling_text = []
                curr = h3.next_sibling
                while curr and curr.name != 'h3':
                    if curr.name:
                        # Convert absolute links if they are relative, or make them target="_blank"
                        for a in curr.find_all('a', href=True):
                            a['target'] = '_blank'
                            a['rel'] = 'noopener noreferrer'
                            if a['href'].startswith('/'):
                                a['href'] = 'https://docs.cloud.google.com' + a['href']
                        sibling_html.append(str(curr))
                        sibling_text.append(curr.get_text())
                    else:
                        text = str(curr).strip()
                        if text:
                            sibling_text.append(text)
                    curr = curr.next_sibling
                
                full_html = "".join(sibling_html)
                full_text = " ".join(sibling_text).strip()
                full_text = re.sub(r'\s+', ' ', full_text)
                
                # Build unique ID
                safe_date = re.sub(r'[^a-zA-Z0-9]', '_', date_str)
                safe_type = re.sub(r'[^a-zA-Z0-9]', '_', update_type)
                update_id = f"{safe_date}_{safe_type}_{idx}"
                
                # Section anchor in release notes page is usually June_25_2026
                section_link = f"{link}#{safe_date}"
                
                updates.append({
                    "id": update_id,
                    "date": date_str,
                    "updated": updated_str,
                    "type": update_type,
                    "content_html": full_html,
                    "content_text": full_text,
                    "link": section_link
                })
                
        CACHE["data"] = updates
        return updates, None
        
    except Exception as e:
        # If we have cached data, fall back to it
        if CACHE["data"] is not None:
            return CACHE["data"], f"Failed to fetch live feed: {str(e)}. Displaying cached content."
        return None, f"Failed to fetch release notes: {str(e)}"

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def api_release_notes():
    force = request.args.get('force', 'false').lower() == 'true'
    data, error = fetch_and_parse_feed(force_refresh=force)
    
    if data is None:
        return jsonify({"success": False, "error": error}), 500
        
    response_data = {
        "success": True,
        "updates": data
    }
    if error:
        response_data["warning"] = error
        
    return jsonify(response_data)

if __name__ == '__main__':
    # Get port from environment or default to 5000
    port = int(os.environ.get('PORT', 5000))
    app.run(host='0.0.0.0', port=port, debug=True)
