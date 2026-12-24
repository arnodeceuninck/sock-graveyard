// The server sends UTC without saying so
const parse = (value: string) => new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value}Z`);

export const formatDate = (value: string) =>
  parse(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export const formatTime = (value: string) =>
  parse(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export const isRecent = (value: string, seconds: number) =>
  Date.now() - parse(value).getTime() < seconds * 1000;
