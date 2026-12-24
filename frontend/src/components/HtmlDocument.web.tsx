import React from 'react';

// react-native-webview has no web version
export default function HtmlDocument({ html, title }: { html: string; title: string }) {
  return (
    <iframe
      title={title}
      srcDoc={html}
      sandbox="allow-popups allow-top-navigation-by-user-activation"
      style={{ flex: 1, width: '100%', border: 0 }}
    />
  );
}
