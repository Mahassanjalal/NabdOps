import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { I18nService } from '../../core/i18n/i18n.service';
@Component({ selector:'signeva-register', standalone:true, imports:[CommonModule,ReactiveFormsModule,RouterLink], templateUrl:'./register.component.html' })
export class RegisterComponent {
  private fb=inject(FormBuilder); private http=inject(HttpClient); private router=inject(Router); private route=inject(ActivatedRoute); i18n=inject(I18nService);
  loading=signal(false); error=signal('');
  form=this.fb.nonNullable.group({displayName:['',[Validators.required,Validators.minLength(2),Validators.maxLength(80)]],email:['',[Validators.required,Validators.email]],password:['',[Validators.required,Validators.minLength(10),Validators.maxLength(72)]]});
  submit(){if(this.form.invalid)return;this.loading.set(true);this.http.post<any>('/api/auth/register',this.form.getRawValue()).subscribe({next:r=>{sessionStorage.setItem('signeva.accessToken',r.accessToken);sessionStorage.setItem('signeva.refreshToken',r.refreshToken);sessionStorage.setItem('signeva.displayName',r.user.displayName);sessionStorage.setItem('signeva.email',r.user.email);const next=this.route.snapshot.queryParamMap.get('next');this.router.navigateByUrl(next&&next.startsWith('/')?next:'/workspace');},error:e=>{this.error.set(e.error?.message||'Could not create account');this.loading.set(false);}});}
}
