import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
@Component({selector:'nabops-login',standalone:true,imports:[CommonModule,ReactiveFormsModule],templateUrl:'./login.component.html'})
export class LoginComponent {
  private fb=inject(FormBuilder);private http=inject(HttpClient);private router=inject(Router);
  loading=signal(false);error=signal('');
  form=this.fb.nonNullable.group({email:['',[Validators.required,Validators.email]],password:['',[Validators.required,Validators.minLength(10)]]});
  submit(){if(this.form.invalid)return;this.loading.set(true);this.error.set('');this.http.post<any>('/api/auth/login',this.form.getRawValue()).subscribe({next:r=>{sessionStorage.setItem('nabops.accessToken',r.accessToken);sessionStorage.setItem('nabops.refreshToken',r.refreshToken);sessionStorage.setItem('nabops.displayName',r.user.displayName);sessionStorage.setItem('nabops.email',r.user.email);this.router.navigate(['/workspace']);},error:e=>{this.error.set(e.error?.message||'Sign in failed');this.loading.set(false);}});}
}