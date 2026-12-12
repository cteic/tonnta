export {};

if (process.env.EXPO_PUBLIC_E2E === '1') {
  void import('./install-fixture-fetch');
}
