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

import { ChatRoomComponent }
  from './pages/chat-room/chat-room.component';

import { SettingsComponent }
  from './pages/settings/settings.component';

export const routes: Routes = [

  // Default page

  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full'
  },

  // Authentication

  {
    path: 'login',
    component: LoginComponent
  },

  {
    path: 'register',
    component: RegisterComponent
  },

  // Dashboard

  {
    path: 'home',
    component: DashboardComponent
  },

  // Discover

  {
    path: 'discover',
    component: DiscoverComponent
  },

  // Matches

  {
    path: 'matches',
    component: MatchesComponent
  },

  // Conversations

  {
    path: 'chats',
    component: ChatsComponent
  },

  // Individual chat room

  {
    path: 'chat-room/:matchId',
    component: ChatRoomComponent
  },

  // Profile

  {
    path: 'profile',
    component: HomeComponent
  },

  // Edit profile

  {
    path: 'edit-profile',
    component: EditProfileComponent
  },

  // Settings

  {
    path: 'settings',
    component: SettingsComponent
  },

  // Invalid URLs

  {
    path: '**',
    redirectTo: 'login'
  }

];