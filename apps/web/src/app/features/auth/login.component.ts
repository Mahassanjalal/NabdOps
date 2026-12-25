import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthSessionService } from '../../core/auth/auth-session.service';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { I18nService } from '../../core/i18n/i18n.service';
@Component({selector:'signeva-login',standalone:true,imports:[CommonModule,ReactiveFormsModule,FormsModule],templateUrl:'./login.component.html'})
export class LoginComponent {
  private fb=inject(FormBuilder);private session=inject(AuthSessionService);private router=inject(Router);private route=inject(ActivatedRoute);i18n=inject(I18nService);
  loading=signal(false);ssoLoading=signal(false);error=signal('');ssoSlug='';
  form=this.fb.nonNullable.group({email:['',[Validators.required,Validators.email]],password:['',[Validators.required,Validators.minLength(10)]]});
  constructor(){const ssoError=this.route.snapshot.queryParamMap.get('ssoError');if(ssoError)this.error.set(ssoError);}
  submit(){if(this.form.invalid)return;this.loading.set(true);this.error.set('');this.session.login(this.form.getRawValue()).subscribe({next:()=>this.goNext(),error:e=>{this.error.set(e.error?.message||'Sign in failed');this.loading.set(false);}});}
  ssoLogin(){const slug=this.ssoSlug.trim();if(!slug)return;this.ssoLoading.set(true);this.error.set('');this.session.ssoStart(slug).subscribe({next:r=>{window.location.href=r.url;},error:e=>{this.error.set(e.error?.message||'Could not start SSO sign in');this.ssoLoading.set(false);}});}
  private goNext(){const next=this.route.snapshot.queryParamMap.get('next');this.router.navigateByUrl(next&&next.startsWith('/')?next:'/workspace');}
}
