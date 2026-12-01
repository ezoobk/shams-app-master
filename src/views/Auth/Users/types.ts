export interface UserFormState {
  username: string;
  displayName: string;
  password: string;
  role: 'admin' | 'user';
  jobTitle: string;
  signature: string;
  stamp: string;
  permissions: Record<string, string[]>;
}

export const EMPTY_USER_FORM: UserFormState = {
  username: '',
  displayName: '',
  password: '',
  role: 'user',
  jobTitle: '',
  signature: '',
  stamp: '',
  permissions: {},
};
