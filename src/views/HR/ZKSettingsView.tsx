import React from 'react';
import { useDirectZkSync } from '../../hooks/useDirectZkSync';
import { DirectZkSettings } from './ZKSettings/DirectZkSettings';
import { FingerprintSetup } from './ZKSettings/FingerprintSetup';

export const ZKSettingsView: React.FC = () => (useDirectZkSync() ? <DirectZkSettings /> : <FingerprintSetup />);
