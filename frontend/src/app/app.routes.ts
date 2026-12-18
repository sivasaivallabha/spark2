import { Routes } from '@angular/router';

import { LoginComponent } from './pages/login/login.component';
import { RegisterComponent } from './pages/register/register.component';
import { HomeComponent } from './pages/home/home.component';

export const routes: Routes = [

  // Default page
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full'
  },

  // Login page
  {
    path: 'login',
    component: LoginComponent
  },

  // Registration page
  {
    path: 'register',
    component: RegisterComponent
  },

  // Home page
  {
    path: 'home',
    component: HomeComponent
  },

  // Handle invalid URLs
  {
    path: '**',
    redirectTo: 'login'
  }

];