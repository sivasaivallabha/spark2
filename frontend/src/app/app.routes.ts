import { Routes } from '@angular/router';

import { LoginComponent }
  from './pages/login/login.component';

import { RegisterComponent }
  from './pages/register/register.component';

import { DashboardComponent }
  from './pages/dashboard/dashboard.component';

import { HomeComponent }
  from './pages/home/home.component';

import { EditProfileComponent }
  from './pages/edit-profile/edit-profile.component';

import { DiscoverComponent }
  from './pages/discover/discover.component';

import { MatchesComponent }
  from './pages/matches/matches.component';

import { ChatsComponent }
  from './pages/chats/chats.component';

import { SettingsComponent }
  from './pages/settings/settings.component';

export const routes: Routes = [

  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full'
  },

  {
    path: 'login',
    component: LoginComponent
  },

  {
    path: 'register',
    component: RegisterComponent
  },

  {
    path: 'home',
    component: DashboardComponent
  },

  {
    path: 'discover',
    component: DiscoverComponent
  },

  {
    path: 'matches',
    component: MatchesComponent
  },

  {
    path: 'chats',
    component: ChatsComponent
  },

  {
    path: 'profile',
    component: HomeComponent
  },

  {
    path: 'edit-profile',
    component: EditProfileComponent
  },

  {
    path: 'settings',
    component: SettingsComponent
  },

  {
    path: '**',
    redirectTo: 'login'
  }

];