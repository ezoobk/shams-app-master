import { useState } from 'react';
import { LoginView } from '../Auth/LoginView';
import { LandingView } from './LandingView';
import { readPublicEntryScreen, type PublicEntryScreen } from './landingVisibility';

/** Signed-out shell: the landing page for first visits, otherwise the login / company registration forms. */
export function PublicEntry() {
  const [screen, setScreen] = useState<PublicEntryScreen>(() => readPublicEntryScreen());

  if (screen === 'landing') {
    return (
      <LandingView
        onLogin={() => {
          setScreen('login');
          window.scrollTo(0, 0);
        }}
        onRegister={() => {
          setScreen('register');
          window.scrollTo(0, 0);
        }}
      />
    );
  }
  return <LoginView key={screen} initialMode={screen} onShowLanding={() => setScreen('landing')} />;
}
