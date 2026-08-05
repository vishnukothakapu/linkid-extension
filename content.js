chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'AUTO_FILL') {
    const links = request.links || [];
    let filledCount = 0;

    // A map of common keywords in input names/labels to LinkID platform names
    const platformKeywords = {
      'github': ['github'],
      'linkedin': ['linkedin', 'linked in'],
      'twitter': ['twitter', 'x.com'],
      'portfolio': ['portfolio', 'website', 'personal site'],
      'dribbble': ['dribbble'],
      'behance': ['behance'],
      'youtube': ['youtube'],
      'instagram': ['instagram']
    };

    // Find all text and url inputs
    const inputs = document.querySelectorAll('input[type="text"], input[type="url"], input:not([type])');

    inputs.forEach(input => {
      // Get context to figure out what this input is for
      const name = (input.name || '').toLowerCase();
      const id = (input.id || '').toLowerCase();
      const placeholder = (input.placeholder || '').toLowerCase();
      
      // Also look for labels associated with this input
      let labelText = '';
      if (input.labels && input.labels.length > 0) {
        labelText = input.labels[0].textContent.toLowerCase();
      } else {
        // Try finding a preceding element that might act as a label
        const prev = input.previousElementSibling;
        if (prev) labelText = prev.textContent.toLowerCase();
      }

      const combinedText = `${name} ${id} ${placeholder} ${labelText}`;

      // Check if we already filled this to avoid overwriting user data
      if (input.value && input.value.length > 0 && !input.hasAttribute('data-linkid-filled')) return;

      // Find a matching platform
      for (const [platform, keywords] of Object.entries(platformKeywords)) {
        if (keywords.some(kw => combinedText.includes(kw))) {
          
          // We found a match! Does the user have this link?
          // Default portfolio/website to their main LinkID if no specific platform matches
          let matchingLink = links.find(l => l.platform.toLowerCase() === platform);
          
          if (!matchingLink && platform === 'portfolio') {
             // If we didn't find a specific portfolio link, use the main LinkID profile URL?
             // Or we could just skip. Let's try to find any link labeled "portfolio" or "website"
             matchingLink = links.find(l => 
               l.label.toLowerCase().includes('portfolio') || 
               l.label.toLowerCase().includes('website')
             );
          }

          if (matchingLink) {
            input.value = matchingLink.url;
            input.setAttribute('data-linkid-filled', 'true');
            
            // Trigger events so React/Vue/Angular forms detect the change
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            
            // Highlight it temporarily so the user sees it
            const originalBg = input.style.backgroundColor;
            input.style.transition = 'background-color 0.5s';
            input.style.backgroundColor = '#dbeafe'; // Light blue
            setTimeout(() => {
              input.style.backgroundColor = originalBg;
            }, 1500);

            filledCount++;
          }
          break; // Stop checking other platforms for this input
        }
      }
    });

    sendResponse({ success: true, filledCount });
  }
  return true;
});
