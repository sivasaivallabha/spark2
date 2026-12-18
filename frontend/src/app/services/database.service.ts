import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface DatabaseResponse {
  success: boolean;
  message: string;
  database: string;
  totalProfiles: number;
}

@Injectable({
  providedIn: 'root'
})
export class DatabaseService {

  private http = inject(HttpClient);

  private apiUrl = 'http://localhost:3000';

  checkDatabase(): Observable<DatabaseResponse> {
    return this.http.get<DatabaseResponse>(
      `${this.apiUrl}/check-db`
    );
  }
}