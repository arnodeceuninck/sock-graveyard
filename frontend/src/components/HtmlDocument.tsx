import React from 'react';
import { WebView } from 'react-native-webview';

export default function HtmlDocument({ html }: { html: string; title: string }) {
  return <WebView originWhitelist={['*']} source={{ html }} style={{ flex: 1 }} />;
}
